import os
import uuid
import json
import hashlib
from datetime import datetime, timedelta
from typing import Dict, Any, List, Optional, Tuple
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from utils.logging import get_logger, sanitize_log_message
from database import async_session_factory
from models.entities import (
    Workflow,
    WorkflowExecution,
    Content,
    Asset,
    ContentVariant,
    Clip,
    ClipVariant,
    PlatformConnection,
    Publication,
    Job,
    SourceFeedItem
)
from services.audiogram_service import audiogram_service
from services.drip_queue_service import drip_queue_service
from services.media_service import media_processor
from services.publishing_service import publishing_service
from services.queue_service import queue_service
from services.storage_service import storage_service
from services.watermark_service import watermark_service

logger = get_logger("WorkflowEngineService")

ASPECT_TO_VARIANT_TYPE = {
    "9:16": "VERTICAL_9_16",
    "1:1": "SQUARE_1_1",
    "4:5": "PORTRAIT_4_5",
    "16:9": "LANDSCAPE_16_9",
}


class WorkflowEngineService:
    """
    Executes automated end-to-end repurposing workflows:
    Source Ingestion -> Filter Evaluation -> Media Transformation (FFmpeg) ->
    Idempotent Publication Creation -> Job Dispatch -> Remote State Reconciliation.
    """

    def compute_execution_idempotency_key(
        self,
        workflow_id: str,
        content_id: str,
        feed_item_id: Optional[str],
        actions_cfg: Dict[str, Any],
        custom_caption: Optional[str] = None
    ) -> str:
        raw = json.dumps(
            {
                "workflow_id": workflow_id,
                "content_id": content_id,
                "feed_item_id": feed_item_id or "",
                "actions": actions_cfg or {},
                "custom_caption": (custom_caption or "").strip()
            },
            sort_keys=True
        )
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    async def execute_workflow(
        self,
        db: AsyncSession,
        workflow_id: str,
        content_id: Optional[str] = None,
        feed_item_id: Optional[str] = None,
        custom_caption: Optional[str] = None,
        force: bool = False
    ) -> Dict[str, Any]:
        workflow = await db.get(Workflow, workflow_id)
        if not workflow:
            raise ValueError(f"Workflow '{workflow_id}' not found.")

        if not workflow.active:
            return {"status": "skipped", "message": f"Workflow '{workflow.name}' is inactive."}

        # Resolve Content
        content: Optional[Content] = None
        if content_id:
            content = await db.get(Content, content_id)
        elif feed_item_id:
            feed_item = await db.get(SourceFeedItem, feed_item_id)
            if feed_item:
                if feed_item.content_id:
                    content = await db.get(Content, feed_item.content_id)
                if not content:
                    content = Content(
                        id=f"cnt_{uuid.uuid4().hex[:12]}",
                        title=feed_item.title or "Untitled Feed Episode",
                        content_type="AUDIO",
                        status="READY",
                        text_content=feed_item.description or feed_item.title or ""
                    )
                    db.add(content)
                    feed_item.content_id = content.id
                    feed_item.ingestion_status = "INGESTED"
                    await db.flush()

        if not content:
            raise ValueError("No Content found to execute workflow against.")

        actions_cfg = workflow.actions_config or {}
        idem_key = self.compute_execution_idempotency_key(
            workflow_id=workflow.id,
            content_id=content.id,
            feed_item_id=feed_item_id,
            actions_cfg=actions_cfg,
            custom_caption=custom_caption
        )

        # Idempotency check: prevent duplicate workflow runs & duplicate publications
        if not force:
            existing_exec_res = await db.execute(
                select(WorkflowExecution).where(
                    WorkflowExecution.idempotency_key == idem_key,
                    WorkflowExecution.status.in_([
                        "PROCESSING_MEDIA",
                        "DISPATCHED",
                        "WAITING_APPROVAL",
                        "CONFIRMED_PUBLISHED",
                        "SUCCEEDED"
                    ])
                ).order_by(WorkflowExecution.created_at.desc())
            )
            existing_exec = existing_exec_res.scalars().first()
            if existing_exec:
                logger.info(
                    f"Idempotent workflow hit for workflow={workflow.id}, content={content.id} "
                    f"(existing execution={existing_exec.id}, status={existing_exec.status})."
                )
                return {
                    "status": existing_exec.status.lower(),
                    "stage": existing_exec.stage,
                    "idempotent_replay": True,
                    "execution_id": existing_exec.id,
                    "workflow_id": workflow.id,
                    "variant_id": existing_exec.variant_id,
                    "publications_count": len(existing_exec.publication_ids),
                    "publication_ids": existing_exec.publication_ids,
                    "job_ids": existing_exec.job_ids
                }

        # Stage 1: CREATED
        execution = WorkflowExecution(
            id=f"wfx_{uuid.uuid4().hex[:12]}",
            workflow_id=workflow.id,
            source_feed_item_id=feed_item_id,
            content_id=content.id,
            status="PROCESSING_MEDIA",
            stage="CREATED",
            idempotency_key=idem_key,
            logs_json="[]"
        )
        db.add(execution)
        await db.flush()

        logs: List[str] = [f"Starting workflow '{workflow.name}' for Content '{content.title}' ({content.id})"]

        try:
            # 1. Evaluate Filter Rules
            passed, filter_msg = self._evaluate_filters(workflow, content)
            if not passed:
                logs.append(f"Filter check skipped: {filter_msg}")
                execution.status = "SKIPPED"
                execution.stage = "SKIPPED"
                execution.error = filter_msg
                execution.logs_json = json.dumps(logs)
                execution.completed_at = datetime.utcnow()
                await db.commit()
                return {"status": "skipped", "stage": "SKIPPED", "reason": filter_msg, "execution_id": execution.id}

            logs.append("All workflow filters passed successfully.")

            # Stage 2: PROCESSING_MEDIA (committed so crashes during FFmpeg are observable)
            execution.stage = "PROCESSING_MEDIA"
            execution.status = "PROCESSING_MEDIA"
            execution.logs_json = json.dumps(logs)
            await db.commit()

            # 2. Execute Declared Media Transformation BEFORE Publication
            action_type = (actions_cfg.get("action_type") or "NONE").upper()
            target_variant_id: Optional[str] = None
            resolved_modality = "TEXT" if (content.content_type or "").upper() == "TEXT" else "VIDEO"

            if action_type == "AUDIOGRAM":
                if content.content_type not in ("AUDIO", "PODCAST"):
                    raise ValueError(f"AUDIOGRAM action requires AUDIO/PODCAST content, got '{content.content_type}'.")
                logs.append("Executing FFmpeg audiogram transformation.")
                audiogram_res = await self._generate_audiogram_variant(db, content, actions_cfg)
                target_variant_id = audiogram_res["variant_id"]
                resolved_modality = "VIDEO"
                logs.append(f"Audiogram rendered: variant_id={target_variant_id}")

            elif action_type == "FULL_VIDEO":
                if (content.content_type or "").upper() == "TEXT":
                    resolved_modality = "TEXT"
                    logs.append("Content is TEXT; skipping FULL_VIDEO transform.")
                else:
                    logs.append("Executing FULL_VIDEO transformation (watermark strip + aspect ratio reframe).")
                    reframe_res = await self._transform_full_video(db, content, actions_cfg)
                    target_variant_id = reframe_res["variant_id"]
                    resolved_modality = "VIDEO"
                    logs.append(f"Video variant ready: variant_id={target_variant_id}")

            elif action_type == "AI_CLIPS":
                if (content.content_type or "").upper() == "TEXT":
                    resolved_modality = "TEXT"
                    logs.append("Content is TEXT; skipping AI_CLIPS transform.")
                else:
                    logs.append("Executing AI_CLIPS extraction & FFmpeg render.")
                    clip_res = await self._transform_ai_clip(db, content, actions_cfg)
                    target_variant_id = clip_res["variant_id"]
                    resolved_modality = "VIDEO"
                    logs.append(f"Clip variant ready: variant_id={target_variant_id}")

            elif action_type in ("NONE", "PASSTHROUGH"):
                logs.append("No media transformation declared; using source content directly.")
            else:
                raise ValueError(f"Unsupported workflow action_type '{action_type}'.")

            execution.variant_id = target_variant_id

            # Stage 3: Publication Creation & Job Dispatch
            destinations = workflow.destinations or []
            created_publications: List[str] = []
            dispatched_job_ids: List[str] = []

            if destinations:
                drip_cfg = workflow.drip_config or {}
                drip_enabled = bool(drip_cfg.get("drip_enabled", False))
                interval_hours = int(drip_cfg.get("interval_hours", 4) or 4)
                active_start = int(drip_cfg.get("active_hours_start", 9) or 9)
                active_end = int(drip_cfg.get("active_hours_end", 21) or 21)

                scheduled_times: List[datetime] = []
                if drip_enabled and workflow.mode == "AUTOMATIC":
                    scheduled_times = drip_queue_service.calculate_drip_schedule(
                        count=len(destinations),
                        interval_hours=interval_hours,
                        active_hours_start=active_start,
                        active_hours_end=active_end
                    )

                now_utc = datetime.utcnow()

                for idx, dest in enumerate(destinations):
                    platform = (dest.get("platform") or "").lower().strip()
                    if not platform:
                        raise ValueError(f"Destination entry at index {idx} is missing 'platform'.")

                    connector = publishing_service.get_connector(platform)
                    if not connector:
                        raise NotImplementedError(f"Platform '{platform}' has no registered connector.")

                    caps = connector.get_capabilities()
                    if caps.implementation_status == "placeholder":
                        raise NotImplementedError(f"Platform '{platform}' connector is a placeholder and cannot be scheduled or dispatched.")
                    if resolved_modality == "VIDEO" and not caps.video_upload:
                        raise NotImplementedError(f"Platform '{platform}' does not support video_upload for workflow output.")
                    if resolved_modality == "TEXT" and not caps.text_post:
                        raise NotImplementedError(f"Platform '{platform}' does not support text_post for workflow output.")

                    connection = await self._resolve_destination_connection(db, platform, dest.get("connection_id"))
                    if not connection:
                        raise ValueError(f"No CONNECTED account found for destination platform '{platform}'.")

                    caption_tpl = dest.get("custom_caption", "{{title}}\n\n{{description}}")
                    if custom_caption:
                        formatted_caption = custom_caption
                    else:
                        formatted_caption = caption_tpl.replace("{{title}}", content.title or "")
                        formatted_caption = formatted_caption.replace("{{description}}", (content.text_content or "")[:500])

                    privacy = (dest.get("privacy") or "PRIVATE").upper()
                    payload_hash = publishing_service.compute_idempotency_hash(
                        content_id=content.id,
                        variant_id=target_variant_id,
                        platform_connection_id=connection.id,
                        title=content.title or "Reflow Post",
                        privacy=privacy
                    )

                    # Prevent duplicate Publication rows for identical content/variant/connection/title/privacy
                    existing_pub_res = await db.execute(
                        select(Publication).where(
                            Publication.request_payload_hash == payload_hash,
                            Publication.platform_connection_id == connection.id,
                            Publication.status.in_(["DRAFT", "SCHEDULED", "QUEUED", "UPLOADING", "PUBLISHING", "PUBLISHED"])
                        ).order_by(Publication.created_at.desc())
                    )
                    existing_pub = existing_pub_res.scalars().first()
                    if existing_pub:
                        created_publications.append(existing_pub.id)
                        logs.append(f"Reused existing Publication {existing_pub.id} for {platform} (status={existing_pub.status})")
                        continue

                    sched_at = scheduled_times[idx] if (drip_enabled and idx < len(scheduled_times)) else None
                    if workflow.mode != "AUTOMATIC":
                        pub_status = "DRAFT"
                        sched_at = None
                    elif sched_at and sched_at > now_utc:
                        pub_status = "SCHEDULED"
                    else:
                        pub_status = "QUEUED"
                        sched_at = None

                    pub = Publication(
                        id=f"pub_{uuid.uuid4().hex[:12]}",
                        content_id=content.id,
                        variant_id=target_variant_id,
                        platform_connection_id=connection.id,
                        platform=platform,
                        status=pub_status,
                        title=(content.title or "Reflow Post")[:255],
                        description=formatted_caption,
                        privacy=privacy,
                        scheduled_at=sched_at,
                        timezone="UTC" if sched_at else None,
                        request_payload_hash=payload_hash
                    )
                    db.add(pub)
                    await db.flush()
                    created_publications.append(pub.id)

                    if pub_status == "QUEUED":
                        job_id = f"job_wf_{uuid.uuid4().hex[:10]}"
                        job_payload = {
                            "job_id": job_id,
                            "content_id": content.id,
                            "publication_id": pub.id,
                            "job_type": "PLATFORM_PUBLISH",
                            "workflow_execution_id": execution.id
                        }
                        job = Job(
                            id=job_id,
                            content_id=content.id,
                            publication_id=pub.id,
                            type="PLATFORM_PUBLISH",
                            status="QUEUED",
                            payload_json=json.dumps(job_payload),
                            created_at=now_utc
                        )
                        db.add(job)
                        await db.commit()

                        await queue_service.enqueue_media_job(
                            job_id=job_id,
                            content_id=content.id,
                            job_type="PLATFORM_PUBLISH",
                            publication_id=pub.id,
                            workflow_execution_id=execution.id
                        )
                        dispatched_job_ids.append(job_id)
                        logs.append(f"Dispatched Publication {pub.id} to worker queue (Job {job_id}, platform={platform})")
                    elif pub_status == "SCHEDULED":
                        logs.append(f"Scheduled Publication {pub.id} for {platform} at {sched_at.isoformat()}Z")
                    else:
                        logs.append(f"Staged Publication {pub.id} for manual approval on {platform}")

            execution.publication_ids_json = json.dumps(created_publications)
            execution.job_ids_json = json.dumps(dispatched_job_ids)

            if workflow.mode != "AUTOMATIC":
                execution.status = "WAITING_APPROVAL"
                execution.stage = "WAITING_APPROVAL"
                logs.append("Workflow staged publications and is waiting for manual approval.")
            elif created_publications:
                execution.status = "DISPATCHED"
                execution.stage = "DISPATCHED"
                logs.append("Workflow transformed media and dispatched publications; awaiting worker/provider confirmation.")
            else:
                execution.status = "SUCCEEDED"
                execution.stage = "COMPLETED"
                execution.completed_at = datetime.utcnow()
                logs.append("Workflow completed with zero configured destinations.")

            workflow.last_run_at = datetime.utcnow()
            workflow.execution_count = (workflow.execution_count or 0) + 1
            execution.logs_json = json.dumps(logs)
            await db.commit()

            return {
                "status": execution.status.lower(),
                "stage": execution.stage,
                "execution_id": execution.id,
                "workflow_id": workflow.id,
                "variant_id": target_variant_id,
                "publications_count": len(created_publications),
                "publication_ids": created_publications,
                "job_ids": dispatched_job_ids
            }

        except Exception as e:
            safe_err = sanitize_log_message(str(e))
            logger.error(f"Workflow execution failed: {safe_err}", exc_info=True)
            logs.append(f"Error during execution: {safe_err}")
            execution.status = "FAILED"
            execution.stage = "FAILED"
            execution.error = safe_err
            execution.logs_json = json.dumps(logs)
            execution.completed_at = datetime.utcnow()
            await db.commit()
            raise

    async def _resolve_destination_connection(
        self,
        db: AsyncSession,
        platform: str,
        connection_id: Optional[str]
    ) -> Optional[PlatformConnection]:
        if connection_id:
            conn = await db.get(PlatformConnection, connection_id)
            if conn and conn.platform.lower() == platform.lower() and conn.status == "CONNECTED":
                return conn
            return None

        stmt = select(PlatformConnection).where(
            PlatformConnection.platform == platform.lower(),
            PlatformConnection.status == "CONNECTED"
        ).order_by(PlatformConnection.updated_at.desc())
        return (await db.execute(stmt)).scalars().first()

    def _evaluate_filters(self, workflow: Workflow, content: Content) -> Tuple[bool, str]:
        """Evaluates whether content passes workflow filter criteria."""
        filters = workflow.filters or {}
        text_corpus = f"{content.title} {content.text_content or ''}".lower()

        include_tags = [t.lower().strip() for t in filters.get("include_hashtags", []) if t.strip()]
        if include_tags and not any(tag in text_corpus for tag in include_tags):
            return False, f"Content does not contain required include hashtags: {include_tags}"

        exclude_tags = [t.lower().strip() for t in filters.get("exclude_hashtags", []) if t.strip()]
        if exclude_tags and any(tag in text_corpus for tag in exclude_tags):
            return False, f"Content contains excluded hashtag: {exclude_tags}"

        return True, "Passed"

    async def _get_primary_asset_path(self, db: AsyncSession, content: Content) -> Tuple[Asset, str]:
        stmt = select(Asset).where(Asset.content_id == content.id).order_by(Asset.created_at.desc())
        asset = (await db.execute(stmt)).scalars().first()
        if not asset:
            raise ValueError(f"MISSING_SOURCE_ASSET: No media asset found for Content {content.id}.")
        full_path = storage_service.get_real_path(asset.storage_key)
        if not os.path.exists(full_path):
            raise FileNotFoundError(f"MISSING_SOURCE_ASSET: Physical media file missing at {full_path}.")
        return asset, full_path

    async def _generate_audiogram_variant(self, db: AsyncSession, content: Content, actions_cfg: Dict[str, Any]) -> Dict[str, Any]:
        """Synthesizes audiogram video variant using audiogram_service."""
        asset, audio_full_path = await self._get_primary_asset_path(db, content)
        aspect_ratio = actions_cfg.get("aspect_ratio", "9:16")
        waveform_style = actions_cfg.get("waveform_style", "BARS")
        waveform_color = actions_cfg.get("waveform_color", "#6366F1")

        variant_id = f"var_{uuid.uuid4().hex[:12]}"
        out_key = f"content/{content.id}/variants/{variant_id}_audiogram_{aspect_ratio.replace(':', '_')}.mp4"

        res = await audiogram_service.generate_audiogram(
            audio_file_path=audio_full_path,
            output_storage_key=out_key,
            aspect_ratio=aspect_ratio,
            waveform_style=waveform_style,
            waveform_color=waveform_color
        )
        out_full = storage_service.get_real_path(out_key)
        await media_processor.validate_output(out_full, expected_type="video")

        variant = ContentVariant(
            id=variant_id,
            content_id=content.id,
            source_asset_id=asset.id,
            variant_type=ASPECT_TO_VARIANT_TYPE.get(aspect_ratio, "VERTICAL_9_16"),
            storage_key=out_key,
            mime_type="video/mp4",
            file_size=res["file_size"],
            width=res["width"],
            height=res["height"],
            status="READY"
        )
        db.add(variant)
        await db.flush()
        return {"variant_id": variant_id, "storage_key": out_key}

    async def _transform_full_video(self, db: AsyncSession, content: Content, actions_cfg: Dict[str, Any]) -> Dict[str, Any]:
        """Applies optional watermark stripping and FFmpeg aspect-ratio reframing."""
        asset, source_path = await self._get_primary_asset_path(db, content)
        aspect_ratio = actions_cfg.get("aspect_ratio") or (actions_cfg.get("aspect_ratios") or ["9:16"])[0]
        strip_wm = bool(actions_cfg.get("strip_watermark", False))
        variant_type = ASPECT_TO_VARIANT_TYPE.get(aspect_ratio, "VERTICAL_9_16")

        if not strip_wm:
            existing_res = await db.execute(
                select(ContentVariant).where(
                    ContentVariant.content_id == content.id,
                    ContentVariant.variant_type == variant_type,
                    ContentVariant.status == "READY"
                )
            )
            existing_var = existing_res.scalars().first()
            if existing_var and os.path.exists(storage_service.get_real_path(existing_var.storage_key)):
                return {"variant_id": existing_var.id, "storage_key": existing_var.storage_key}

        input_for_reframe = source_path
        if strip_wm:
            clean_key = f"content/{content.id}/variants/nowm_{uuid.uuid4().hex[:10]}.mp4"
            await watermark_service.strip_watermark_via_ffmpeg(source_path, clean_key)
            input_for_reframe = storage_service.get_real_path(clean_key)

        probe = await media_processor.probe_media(input_for_reframe)
        variant_id = f"var_{uuid.uuid4().hex[:12]}"
        out_key = f"content/{content.id}/variants/{aspect_ratio.replace(':', '_')}_{variant_id}.mp4"
        out_full = storage_service.get_real_path(out_key)

        await media_processor.generate_variant(
            input_path=input_for_reframe,
            output_path=out_full,
            target_format=aspect_ratio,
            has_audio=probe.get("has_audio", True)
        )
        out_meta = await media_processor.validate_output(out_full, expected_type="video")

        variant = ContentVariant(
            id=variant_id,
            content_id=content.id,
            source_asset_id=asset.id,
            variant_type=variant_type,
            storage_key=out_key,
            mime_type="video/mp4",
            file_size=out_meta.get("file_size") or os.path.getsize(out_full),
            width=out_meta.get("width"),
            height=out_meta.get("height"),
            duration=out_meta.get("duration"),
            fps=out_meta.get("fps"),
            codec=out_meta.get("codec"),
            status="READY"
        )
        db.add(variant)
        await db.flush()
        return {"variant_id": variant_id, "storage_key": out_key}

    async def _transform_ai_clip(self, db: AsyncSession, content: Content, actions_cfg: Dict[str, Any]) -> Dict[str, Any]:
        """Renders a ready clip variant (or extracts a highlight clip via FFmpeg) before publication."""
        asset, source_path = await self._get_primary_asset_path(db, content)
        aspect_ratios = actions_cfg.get("aspect_ratios") or [actions_cfg.get("aspect_ratio", "9:16")]
        target_ratio = aspect_ratios[0]
        target_var_type = ASPECT_TO_VARIANT_TYPE.get(target_ratio, "VERTICAL_9_16")

        # Check for an existing ready ClipVariant matching target aspect ratio
        clip_stmt = select(Clip).where(Clip.content_id == content.id).order_by(Clip.score.desc())
        clips = (await db.execute(clip_stmt)).scalars().all()
        for cl in clips:
            cv_res = await db.execute(
                select(ClipVariant).where(
                    ClipVariant.clip_id == cl.id,
                    ClipVariant.aspect_ratio == target_ratio,
                    ClipVariant.status == "READY"
                )
            )
            cv = cv_res.scalars().first()
            if cv and os.path.exists(storage_service.get_real_path(cv.storage_key)):
                return {"variant_id": cv.id, "storage_key": cv.storage_key}

        # Create or reuse a Clip and render it with FFmpeg
        meta = await media_processor.probe_media(source_path)
        total_duration = float(meta.get("duration") or asset.duration or 1.0)
        if total_duration <= 0:
            total_duration = 1.0

        clip = clips[0] if clips else None
        if not clip:
            clip = Clip(
                id=f"clp_{uuid.uuid4().hex[:10]}",
                content_id=content.id,
                source_asset_id=asset.id,
                title=f"{content.title[:200]} (Highlight)",
                start_time=0.0,
                end_time=min(total_duration, 60.0),
                duration=min(total_duration, 60.0),
                status="CANDIDATE",
                caption_style=actions_cfg.get("caption_style", "BOLD_PUNCH")
            )
            db.add(clip)
            await db.commit()

        await media_processor.process_clip_media(
            clip_id=clip.id,
            aspect_ratios=[target_ratio],
            include_thumbnail=True,
            burn_captions=False
        )

        cv_res = await db.execute(
            select(ClipVariant).where(
                ClipVariant.clip_id == clip.id,
                ClipVariant.variant_type == target_var_type,
                ClipVariant.status == "READY"
            )
        )
        cv = cv_res.scalars().first()
        if not cv:
            raise RuntimeError(f"Clip rendering completed without producing variant for {target_ratio}.")
        return {"variant_id": cv.id, "storage_key": cv.storage_key}

    async def recover_stale_executions(self, stale_minutes: int = 15) -> int:
        """
        Marks workflow executions left in PROCESSING_MEDIA/RUNNING past stale_minutes
        as FAILED (INTERRUPTED_BY_RESTART) so they can be safely re-executed.
        """
        threshold = datetime.utcnow() - timedelta(minutes=stale_minutes)
        recovered = 0
        async with async_session_factory() as session:
            stmt = select(WorkflowExecution).where(
                WorkflowExecution.status.in_(["PROCESSING_MEDIA", "RUNNING"]),
                WorkflowExecution.created_at <= threshold
            )
            stale_execs = (await session.execute(stmt)).scalars().all()
            for ex in stale_execs:
                ex.status = "FAILED"
                ex.stage = "FAILED"
                ex.error = "INTERRUPTED_BY_RESTART: Media transformation did not finish before restart."
                ex.completed_at = datetime.utcnow()
                logs = ex.logs
                logs.append(ex.error)
                ex.logs_json = json.dumps(logs)
                recovered += 1
            await session.commit()
        if recovered > 0:
            logger.warning(f"Recovered {recovered} stale workflow execution(s).")
        return recovered

    async def reconcile_workflow_executions(self) -> int:
        """
        Advances DISPATCHED workflow executions to CONFIRMED_PUBLISHED, PARTIALLY_PUBLISHED,
        or FAILED once all linked Publications reach terminal states.
        """
        updated = 0
        async with async_session_factory() as session:
            stmt = select(WorkflowExecution).where(WorkflowExecution.status == "DISPATCHED")
            execs = (await session.execute(stmt)).scalars().all()
            for ex in execs:
                pub_ids = ex.publication_ids
                if not pub_ids:
                    ex.status = "SUCCEEDED"
                    ex.stage = "COMPLETED"
                    ex.completed_at = datetime.utcnow()
                    updated += 1
                    continue

                pubs = (await session.execute(select(Publication).where(Publication.id.in_(pub_ids)))).scalars().all()
                if not pubs:
                    continue

                statuses = {p.status for p in pubs}
                if statuses & {"DRAFT", "SCHEDULED", "QUEUED", "UPLOADING", "PUBLISHING"}:
                    continue

                if all(p.status == "PUBLISHED" and p.external_post_id for p in pubs):
                    ex.status = "CONFIRMED_PUBLISHED"
                    ex.stage = "CONFIRMED_PUBLISHED"
                elif any(p.status == "PUBLISHED" and p.external_post_id for p in pubs):
                    ex.status = "PARTIALLY_PUBLISHED"
                    ex.stage = "PARTIALLY_PUBLISHED"
                else:
                    ex.status = "FAILED"
                    ex.stage = "FAILED"
                    ex.error = "; ".join(f"{p.platform}:{p.error_code or 'FAILED'}" for p in pubs if p.status != "PUBLISHED")
                ex.completed_at = datetime.utcnow()
                updated += 1

            await session.commit()
        return updated


workflow_engine_service = WorkflowEngineService()
