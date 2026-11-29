import asyncio
import json
import os
import sys
import tempfile
import uuid
from datetime import datetime, timedelta
from sqlalchemy import select

sys.path.append(os.path.dirname(__file__))

from config import settings
from database import async_session_factory, init_db
from models.entities import (
    Job, Content, Asset, Carousel, Clip, Publication, WorkerHeartbeat
)
from services.queue_service import queue_service
from services.media_service import media_processor
from services.storage_service import storage_service
from services.ai_service import ai_service
from services.carousel_renderer import carousel_renderer
from services.publishing_service import publishing_service
from services.analytics_service import analytics_service
from services.intelligence_service import intelligence_service
from services.scheduler_service import scheduler_service
from services.workflow_engine_service import workflow_engine_service
from utils.logging import get_logger, sanitize_log_message

logger = get_logger("MediaWorker")
WORKER_INSTANCE_ID = f"worker_{uuid.uuid4().hex[:8]}"


def _is_non_retryable_error(exc: Exception) -> bool:
    """Determines whether a job failure is permanent and should move straight to DLQ."""
    if isinstance(exc, (NotImplementedError, PermissionError, FileNotFoundError)):
        return True
    msg = str(exc).lower()
    permanent_markers = (
        "not found",
        "invalid data",
        "moov atom",
        "governance policy",
        "not implemented",
        "does not support",
        "reauthentication required",
        "missing external_account_id",
        "missing public_media_base_url",
        "did not return",
        "unconfirmed status",
    )
    return any(marker in msg for marker in permanent_markers)


async def process_single_job(payload: dict) -> bool:
    """Processes a single job from the queue with dependency-ordered downstream dispatch and reliable ack/DLQ."""
    job_id = payload.get("job_id")
    raw_msg = payload.get("_raw_msg")
    content_id = payload.get("content_id")
    asset_id = payload.get("asset_id")
    carousel_id = payload.get("carousel_id")
    clip_id = payload.get("clip_id")
    job_type = payload.get("job_type", "MEDIA_PROCESSING")

    logger.info(f"Processing job {job_id} (Type: {job_type}) for Content: {content_id or carousel_id}")

    async with async_session_factory() as session:
        job_res = await session.execute(select(Job).where(Job.id == job_id))
        job = job_res.scalar_one_or_none()

        if not job:
            logger.warning(f"Job {job_id} not found in database, cancelling.")
            await queue_service.fail_job(job_id or "unknown", "Job record missing in DB.", error_code="JOB_NOT_FOUND", retryable=False, raw_msg=raw_msg)
            return False

        if content_id and not carousel_id:
            content_res = await session.execute(select(Content).where(Content.id == content_id))
            if not content_res.scalar_one_or_none():
                logger.warning(f"Content {content_id} not found in database, cancelling.")
                job.status = "CANCELLED"
                await session.commit()
                await queue_service.fail_job(job_id, "Target content missing.", error_code="CONTENT_NOT_FOUND", retryable=False, raw_msg=raw_msg)
                return False

        job.status = "RUNNING"
        job.started_at = datetime.utcnow()
        job.attempts += 1
        await session.commit()

    try:
        if job_type == "MEDIA_PROCESSING":
            await media_processor.process_content_media(content_id, asset_id)

            next_job_id = f"job_{uuid.uuid4().hex[:12]}"
            async with async_session_factory() as session:
                next_job = Job(
                    id=next_job_id,
                    content_id=content_id,
                    asset_id=asset_id,
                    type="TRANSCRIPTION",
                    status="QUEUED",
                    payload_json=json.dumps({"job_id": next_job_id, "content_id": content_id, "asset_id": asset_id, "job_type": "TRANSCRIPTION"}),
                    created_at=datetime.utcnow()
                )
                session.add(next_job)
                await session.commit()

            await queue_service.enqueue_media_job(next_job_id, content_id, asset_id, job_type="TRANSCRIPTION")

        elif job_type == "TRANSCRIPTION":
            async with async_session_factory() as session:
                asset_res = await session.execute(select(Asset).where(Asset.id == asset_id))
                asset = asset_res.scalar_one_or_none()
                if not asset:
                    raise ValueError(f"Asset {asset_id} not found.")
                orig_path = storage_service.get_real_path(asset.storage_key)

            temp_audio = tempfile.mktemp(suffix=".mp3", prefix=f"reflow_audio_{content_id}_")
            try:
                await media_processor.extract_audio(orig_path, temp_audio)
                await ai_service.transcribe_content_audio(content_id, temp_audio)
            finally:
                if os.path.exists(temp_audio):
                    os.remove(temp_audio)

            next_job_id = f"job_{uuid.uuid4().hex[:12]}"
            async with async_session_factory() as session:
                next_job = Job(
                    id=next_job_id,
                    content_id=content_id,
                    asset_id=asset_id,
                    type="CONTENT_ANALYSIS",
                    status="QUEUED",
                    payload_json=json.dumps({"job_id": next_job_id, "content_id": content_id, "asset_id": asset_id, "job_type": "CONTENT_ANALYSIS"}),
                    created_at=datetime.utcnow()
                )
                session.add(next_job)
                await session.commit()

            await queue_service.enqueue_media_job(next_job_id, content_id, asset_id, job_type="CONTENT_ANALYSIS")

        elif job_type == "CONTENT_ANALYSIS":
            await ai_service.generate_content_brief(content_id)

            next_job_id = f"job_{uuid.uuid4().hex[:12]}"
            async with async_session_factory() as session:
                next_job = Job(
                    id=next_job_id,
                    content_id=content_id,
                    asset_id=asset_id,
                    type="CONTENT_GENERATION",
                    status="QUEUED",
                    payload_json=json.dumps({"job_id": next_job_id, "content_id": content_id, "asset_id": asset_id, "job_type": "CONTENT_GENERATION"}),
                    created_at=datetime.utcnow()
                )
                session.add(next_job)
                await session.commit()

            await queue_service.enqueue_media_job(next_job_id, content_id, asset_id, job_type="CONTENT_GENERATION")

        elif job_type == "CONTENT_GENERATION":
            await ai_service.generate_platform_content(
                content_id=content_id,
                platforms=["LINKEDIN", "INSTAGRAM", "X", "YOUTUBE"]
            )
            from services.event_bus import event_bus_service
            async with async_session_factory() as session:
                await event_bus_service.dispatch_event("content.ready", content_id, session)

        elif job_type == "CAROUSEL_GENERATION":
            slide_count = payload.get("slide_count", 5)
            template = payload.get("template", "MINIMAL")
            tone = payload.get("tone", "informative")
            custom_prompt = payload.get("custom_prompt")

            await ai_service.plan_and_persist_carousel(
                carousel_id=carousel_id,
                content_id=content_id,
                target_slide_count=slide_count,
                template=template,
                tone=tone,
                custom_instructions=custom_prompt
            )
            await carousel_renderer.render_carousel_deck(carousel_id)

        elif job_type == "CAROUSEL_RENDER":
            await carousel_renderer.render_carousel_deck(carousel_id)
            from services.event_bus import event_bus_service
            async with async_session_factory() as session:
                await event_bus_service.dispatch_event("carousel.ready", carousel_id, session)

        elif job_type == "CLIP_DISCOVERY":
            await ai_service.discover_and_persist_clips(
                content_id=content_id,
                min_duration=payload.get("min_duration", 15.0),
                max_duration=payload.get("max_duration", 90.0),
                target_count=payload.get("target_count", 5),
                force_refresh=payload.get("force_refresh", False)
            )

        elif job_type in ["CLIP_RENDER", "CLIP_CAPTION_RENDER"]:
            clip_id = payload.get("clip_id")
            aspect_ratios = payload.get("aspect_ratios", ["9:16"])
            inc_thumb = payload.get("include_thumbnail", True)
            burn_caps = payload.get("burn_captions", job_type == "CLIP_CAPTION_RENDER")
            cap_style = payload.get("caption_style")
            hl_words = payload.get("highlight_keywords")

            await media_processor.process_clip_media(
                clip_id=clip_id,
                aspect_ratios=aspect_ratios,
                include_thumbnail=inc_thumb,
                burn_captions=burn_caps,
                caption_style=cap_style,
                highlight_keywords=hl_words
            )
            from services.event_bus import event_bus_service
            async with async_session_factory() as session:
                await event_bus_service.dispatch_event("clip.ready", clip_id, session)

        elif job_type == "PLATFORM_PUBLISH":
            publication_id = payload.get("publication_id")
            if not publication_id:
                raise ValueError("PLATFORM_PUBLISH job payload missing publication_id.")

            pub_res = await publishing_service.execute_publication_job(publication_id=publication_id)

            if pub_res and pub_res.get("status") == "published":
                ana_job_id = f"job_ana_{uuid.uuid4().hex[:8]}"
                async with async_session_factory() as session:
                    ana_job = Job(
                        id=ana_job_id,
                        content_id=content_id,
                        publication_id=publication_id,
                        type="ANALYTICS_SYNC",
                        status="QUEUED",
                        payload_json=json.dumps({"job_id": ana_job_id, "content_id": content_id, "publication_id": publication_id, "job_type": "ANALYTICS_SYNC"}),
                        created_at=datetime.utcnow()
                    )
                    session.add(ana_job)
                    await session.commit()

                await queue_service.enqueue_media_job(
                    job_id=ana_job_id,
                    content_id=content_id,
                    job_type="ANALYTICS_SYNC",
                    publication_id=publication_id
                )
                from services.event_bus import event_bus_service
                async with async_session_factory() as session:
                    await event_bus_service.dispatch_event("publication.succeeded", publication_id, session)
            elif pub_res and pub_res.get("status") == "processing":
                logger.info(f"Publication {publication_id} still processing remotely; skipping analytics sync until confirmed.")
            else:
                from services.event_bus import event_bus_service
                async with async_session_factory() as session:
                    await event_bus_service.dispatch_event("publication.failed", publication_id, session)

            await workflow_engine_service.reconcile_workflow_executions()

        elif job_type == "ANALYTICS_SYNC":
            publication_id = payload.get("publication_id")
            await analytics_service.sync_publication_metrics(publication_id=publication_id)
            from services.event_bus import event_bus_service
            async with async_session_factory() as session:
                await event_bus_service.dispatch_event("analytics.updated", publication_id, session)

        elif job_type == "INTELLIGENCE_ANALYSIS":
            await intelligence_service.run_full_analysis()

        elif job_type == "EXPERIMENT_EVALUATION":
            experiment_id = payload.get("experiment_id")
            from services.experiment_service import experiment_service
            async with async_session_factory() as session:
                await experiment_service.evaluate_experiment(session, experiment_id)
            from services.event_bus import event_bus_service
            async with async_session_factory() as session:
                await event_bus_service.dispatch_event("experiment.completed", experiment_id, session)

        elif job_type == "AUTOMATION_EXECUTION":
            execution_id = payload.get("execution_id")
            from services.automation_service import automation_service
            async with async_session_factory() as session:
                await automation_service.execute_execution_pipeline(session, execution_id)

        elif job_type == "QUALITY_CONTROL":
            variant_id = payload.get("variant_id")
            publication_id = payload.get("publication_id")
            platform = payload.get("platform", "linkedin")
            from services.quality_control_service import quality_control_service
            async with async_session_factory() as session:
                await quality_control_service.run_pipeline(
                    session=session,
                    content_id=content_id,
                    variant_id=variant_id,
                    publication_id=publication_id,
                    platform=platform
                )

        # Mark Job SUCCEEDED and ack SystemJob/Redis processing item
        async with async_session_factory() as session:
            job_res = await session.execute(select(Job).where(Job.id == job_id))
            job = job_res.scalar_one_or_none()
            if job:
                job.status = "SUCCEEDED"
                job.completed_at = datetime.utcnow()
                job.error = None
                await session.commit()

        await queue_service.complete_job(job_id, raw_msg=raw_msg)

        from services.notification_service import notification_service
        if job_type in ["MEDIA_PROCESSING", "CONTENT_GENERATION"]:
            await notification_service.create_notification(
                notification_type="PROCESSING_COMPLETE",
                title="Processing Complete",
                message=f"Content processing & AI generation completed for ID {content_id}.",
                severity="SUCCESS",
                entity_type="content",
                entity_id=content_id
            )
        elif job_type in ["CAROUSEL_GENERATION", "CAROUSEL_RENDER"]:
            await notification_service.create_notification(
                notification_type="PROCESSING_COMPLETE",
                title="Carousel Ready",
                message="Carousel deck rendered successfully.",
                severity="SUCCESS",
                entity_type="carousel",
                entity_id=carousel_id
            )
        elif job_type in ["CLIP_DISCOVERY", "CLIP_RENDER"]:
            await notification_service.create_notification(
                notification_type="PROCESSING_COMPLETE",
                title="Clip Rendered",
                message="Intelligent video clip rendered successfully.",
                severity="SUCCESS",
                entity_type="clip",
                entity_id=clip_id
            )

        logger.info(f"Job {job_id} ({job_type}) completed successfully.")
        return True

    except Exception as e:
        err_msg = sanitize_log_message(str(e))
        logger.error(f"Job {job_id} ({job_type}) failed on attempt: {err_msg}")

        is_permanent = _is_non_retryable_error(e)
        retry_payload = {k: v for k, v in payload.items() if k != "_raw_msg"}

        async with async_session_factory() as session:
            job_res = await session.execute(select(Job).where(Job.id == job_id))
            job = job_res.scalar_one_or_none()

            content_res = None
            if content_id:
                content_res_obj = await session.execute(select(Content).where(Content.id == content_id))
                content_res = content_res_obj.scalar_one_or_none()

            if carousel_id and not content_id:
                c_obj = await session.execute(select(Carousel).where(Carousel.id == carousel_id))
                c_item = c_obj.scalar_one_or_none()
                if c_item:
                    c_item.status = "FAILED"

            if clip_id:
                cl_obj = await session.execute(select(Clip).where(Clip.id == clip_id))
                cl_item = cl_obj.scalar_one_or_none()
                if cl_item:
                    cl_item.status = "FAILED"

            should_retry = bool(job and not is_permanent and job.attempts < job.max_attempts)
            if job:
                if should_retry:
                    job.status = "RETRYING"
                    job.error = f"Attempt {job.attempts} failed: {err_msg}"
                    await session.commit()
                else:
                    job.status = "FAILED"
                    job.completed_at = datetime.utcnow()
                    job.error = f"Permanent failure: {err_msg}"
                    if content_res and job_type == "MEDIA_PROCESSING":
                        content_res.status = "FAILED"
                    await session.commit()

        await queue_service.fail_job(
            job_id=job_id,
            error_message=err_msg,
            error_code="PERMANENT_FAILURE" if is_permanent else "RETRYABLE_FAILURE",
            retryable=should_retry,
            raw_msg=raw_msg
        )

        if job_type == "PLATFORM_PUBLISH":
            await workflow_engine_service.reconcile_workflow_executions()

        return False


async def reconcile_orphaned_jobs():
    """
    Recovers jobs and in-flight publications stranded by a worker restart:
    1. Moves unacknowledged Redis processing-list messages back to the main queue.
    2. Re-queues orphaned DB Job(status='RUNNING') records with their full persisted payload.
    3. Reconciles publications stuck in UPLOADING/PUBLISHING or QUEUED without an active job.
    """
    try:
        await queue_service.recover_processing_queue()

        async with async_session_factory() as session:
            orphans_res = await session.execute(select(Job).where(Job.status == "RUNNING"))
            orphans = orphans_res.scalars().all()
            for job in orphans:
                logger.info(f"Reconciling orphaned job {job.id} (Type: {job.type}) reset to QUEUED.")
                job.status = "QUEUED"
                await session.commit()
                try:
                    extra_payload = json.loads(job.payload_json or "{}")
                except Exception:
                    extra_payload = {}
                extra_payload.pop("job_id", None)
                extra_payload.pop("content_id", None)
                extra_payload.pop("asset_id", None)
                extra_payload.pop("publication_id", None)
                extra_payload.pop("job_type", None)

                pub_id = job.publication_id or extra_payload.get("publication_id")
                await queue_service.enqueue_media_job(
                    job_id=job.id,
                    content_id=job.content_id,
                    asset_id=job.asset_id,
                    publication_id=pub_id,
                    job_type=job.type,
                    **extra_payload
                )

            # Reconcile stale UPLOADING / PUBLISHING publications
            stale_cutoff = datetime.utcnow() - timedelta(minutes=2)
            pub_res = await session.execute(
                select(Publication).where(
                    Publication.status.in_(["UPLOADING", "PUBLISHING"]),
                    Publication.updated_at <= stale_cutoff
                )
            )
            for pub in pub_res.scalars().all():
                if pub.external_post_id:
                    try:
                        await publishing_service.reconcile_publication_state(pub.id)
                    except Exception as rec_err:
                        logger.warning(f"Remote reconciliation deferred for {pub.id}: {rec_err}")
                elif pub.status == "UPLOADING":
                    pub.status = "FAILED"
                    pub.error_code = "INTERRUPTED_UPLOAD"
                    pub.error_message = "Upload was interrupted by worker restart before provider confirmation."
                    pub.claimed_at = None
                    pub.failed_at = datetime.utcnow()
            await session.commit()

        await scheduler_service.recover_orphaned_queued_publications(older_than_seconds=0)
        await workflow_engine_service.recover_stale_executions()
        await workflow_engine_service.reconcile_workflow_executions()
    except Exception as e:
        logger.warning(f"Orphaned job reconciliation notice: {e}")


async def _persist_worker_heartbeat():
    try:
        async with async_session_factory() as session:
            res = await session.execute(select(WorkerHeartbeat).where(WorkerHeartbeat.worker_id == WORKER_INSTANCE_ID))
            hb = res.scalar_one_or_none()
            now = datetime.utcnow()
            if hb:
                hb.status = "RUNNING"
                hb.last_heartbeat = now
            else:
                session.add(WorkerHeartbeat(
                    id=f"hb_{uuid.uuid4().hex[:10]}",
                    worker_id=WORKER_INSTANCE_ID,
                    worker_type="MEDIA_WORKER",
                    status="RUNNING",
                    last_heartbeat=now
                ))
            await session.commit()
    except Exception:
        pass


async def run_worker():
    """Continuous background worker loop."""
    logger.info(f"Reflow Media & AI Worker started (concurrency={settings.MEDIA_WORKER_CONCURRENCY}). Listening for jobs...")
    await init_db()
    await reconcile_orphaned_jobs()

    last_hb = datetime.utcnow() - timedelta(minutes=1)
    while True:
        try:
            if (datetime.utcnow() - last_hb).total_seconds() >= 15:
                await _persist_worker_heartbeat()
                last_hb = datetime.utcnow()

            job_payload = await queue_service.dequeue_media_job(timeout=3)
            if job_payload:
                await process_single_job(job_payload)
            else:
                await asyncio.sleep(0.5)
        except asyncio.CancelledError:
            logger.info("Media & AI Worker shutting down gracefully.")
            break
        except Exception as e:
            logger.error(f"Unexpected worker error: {e}")
            await asyncio.sleep(1)


if __name__ == "__main__":
    asyncio.run(run_worker())
