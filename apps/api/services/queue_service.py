import json
import uuid
import asyncio
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, List
from sqlalchemy import select, update, delete, func
from sqlalchemy.dialects.postgresql import insert as pg_insert

from config import settings
from database import async_session_factory
from models.entities import SystemJob, DeadLetterJob
from services.resource_manager import resource_manager, QueueOverflowError
from utils.logging import get_logger

logger = get_logger("QueueService")


class QueueService:
    """
    Priority-Aware Reliable Queue Service with Concurrency Control, Backpressure Protection,
    and Redis processing-list crash recovery.
    """
    def __init__(self):
        self.queue_name = settings.REDIS_MEDIA_QUEUE
        self.processing_queue_name = f"{settings.REDIS_MEDIA_QUEUE}:processing"
        self._redis = None
        self._fallback_queue_items: List[Dict[str, Any]] = []

    async def get_redis_client(self):
        if self._redis is None and settings.REDIS_URL:
            try:
                import redis.asyncio as aioredis
                client = aioredis.from_url(settings.REDIS_URL, decode_responses=True, socket_timeout=2.0)
                await client.ping()
                self._redis = client
            except Exception as e:
                logger.warning(f"Redis not available ({e}), using in-process queue fallback.")
                self._redis = None
        return self._redis

    def clear_queue(self):
        """Drains in-process fallback queue (used in testing)."""
        self._fallback_queue_items.clear()

    async def get_queue_depth(self) -> int:
        """Returns total current pending queued jobs across Redis and Fallback queues."""
        try:
            r = await self.get_redis_client()
            if r:
                return await r.llen(self.queue_name)
        except Exception:
            pass
        return len(self._fallback_queue_items)

    async def enqueue_media_job(
        self,
        job_id: str,
        content_id: Optional[str] = None,
        asset_id: Optional[str] = None,
        publication_id: Optional[str] = None,
        job_type: str = "MEDIA_PROCESSING",
        priority: str = "NORMAL",
        resource_category: str = "LIGHTWEIGHT",
        max_retries: int = 3,
        **kwargs
    ) -> bool:
        """
        Records/updates SystemJob state in DB and pushes the job payload to Redis
        (with in-process fallback when Redis is unavailable).
        """
        current_depth = await self.get_queue_depth()
        resource_manager.validate_queue_backpressure(current_depth)

        payload = {
            "job_id": job_id,
            "content_id": content_id,
            "asset_id": asset_id,
            "publication_id": publication_id,
            "job_type": job_type,
            "priority": priority.upper(),
            "resource_category": resource_category.upper(),
            **kwargs
        }
        raw_msg = json.dumps(payload)

        # Upsert SystemJob state in DB so retries/reconciliation never fail with PK collisions
        async with async_session_factory() as session:
            existing = await session.get(SystemJob, job_id)
            if existing:
                existing.status = "QUEUED"
                existing.job_type = job_type
                existing.content_id = content_id or existing.content_id
                existing.asset_id = asset_id or existing.asset_id
                existing.publication_id = publication_id or existing.publication_id
                existing.payload_json = raw_msg
                existing.queued_at = datetime.utcnow()
            else:
                job_obj = SystemJob(
                    id=job_id,
                    job_type=job_type,
                    status="QUEUED",
                    content_id=content_id,
                    asset_id=asset_id,
                    publication_id=publication_id,
                    retry_count=0,
                    max_retries=max_retries,
                    queued_at=datetime.utcnow(),
                    payload_json=raw_msg
                )
                session.add(job_obj)
            await session.commit()

        try:
            r = await self.get_redis_client()
            if r:
                if priority.upper() in ("CRITICAL", "HIGH"):
                    await r.lpush(self.queue_name, raw_msg)
                else:
                    await r.rpush(self.queue_name, raw_msg)
                logger.info(
                    f"Enqueued {priority} {job_type} job {job_id} to Redis queue '{self.queue_name}'.",
                    extra={"job_id": job_id, "content_id": content_id}
                )
                return True
        except Exception as e:
            logger.warning(f"Redis enqueue failed ({e}), pushing to in-process queue.")

        if priority.upper() in ("CRITICAL", "HIGH"):
            self._fallback_queue_items.insert(0, payload)
        else:
            self._fallback_queue_items.append(payload)

        logger.info(
            f"Enqueued {priority} {job_type} job {job_id} to fallback queue.",
            extra={"job_id": job_id, "content_id": content_id}
        )
        return True

    async def dequeue_media_job(self, timeout: int = 2) -> Optional[Dict[str, Any]]:
        """
        Pops a job from Redis (staging it in the processing list for crash recovery)
        or the fallback queue, and marks SystemJob as RUNNING.
        """
        job_data = None
        raw_msg = None
        try:
            r = await self.get_redis_client()
            if r:
                # Use blmove if available for atomic reliable dequeue -> processing list
                if hasattr(r, "blmove"):
                    raw_msg = await r.blmove(self.queue_name, self.processing_queue_name, timeout=timeout, src="LEFT", dest="RIGHT")
                else:
                    res = await r.blpop(self.queue_name, timeout=timeout)
                    if res:
                        _, raw_msg = res
                        await r.rpush(self.processing_queue_name, raw_msg)
                if raw_msg:
                    job_data = json.loads(raw_msg)
                    job_data["_raw_msg"] = raw_msg
        except Exception:
            pass

        if not job_data and self._fallback_queue_items:
            job_data = self._fallback_queue_items.pop(0)

        if job_data and "job_id" in job_data:
            job_id = job_data["job_id"]
            async with async_session_factory() as session:
                res = await session.execute(select(SystemJob).where(SystemJob.id == job_id))
                job = res.scalar_one_or_none()
                if job:
                    job.status = "RUNNING"
                    job.started_at = datetime.utcnow()
                    await session.commit()

        return job_data

    async def _ack_processing_item(self, job_id: str, raw_msg: Optional[str] = None) -> None:
        """Removes a completed/failed message from the Redis processing list."""
        try:
            r = await self.get_redis_client()
            if not r:
                return
            if raw_msg:
                await r.lrem(self.processing_queue_name, 1, raw_msg)
                return
            # Fallback: scan processing list for matching job_id
            items = await r.lrange(self.processing_queue_name, 0, -1)
            for item in items:
                try:
                    parsed = json.loads(item)
                    if parsed.get("job_id") == job_id:
                        await r.lrem(self.processing_queue_name, 1, item)
                except Exception:
                    continue
        except Exception as e:
            logger.warning(f"Non-fatal error acknowledging processing item '{job_id}': {e}")

    async def recover_processing_queue(self) -> int:
        """
        Moves any jobs stranded in Redis processing list back to the main queue
        on worker startup.
        """
        recovered = 0
        try:
            r = await self.get_redis_client()
            if not r:
                return 0
            while True:
                item = await r.rpoplpush(self.processing_queue_name, self.queue_name)
                if not item:
                    break
                recovered += 1
        except Exception as e:
            logger.warning(f"Redis processing queue recovery notice: {e}")
        if recovered > 0:
            logger.warning(f"Recovered {recovered} unacknowledged job(s) from Redis processing list.")
        return recovered

    async def complete_job(self, job_id: str, result_summary: Optional[str] = None, raw_msg: Optional[str] = None):
        """Marks a SystemJob as SUCCEEDED in the database and acknowledges Redis processing item."""
        await self._ack_processing_item(job_id, raw_msg=raw_msg)
        async with async_session_factory() as session:
            res = await session.execute(select(SystemJob).where(SystemJob.id == job_id))
            job = res.scalar_one_or_none()
            if job:
                job.status = "SUCCEEDED"
                job.completed_at = datetime.utcnow()
                job.last_error = None
                job.error_code = None
                await session.commit()
                logger.info(f"SystemJob '{job_id}' completed successfully.", extra={"job_id": job_id})

    async def fail_job(
        self,
        job_id: str,
        error_message: str,
        error_code: str = "PROCESSING_FAILED",
        retryable: bool = True,
        raw_msg: Optional[str] = None
    ) -> bool:
        """
        Handles job failure, retrying when retryable and attempts remain, or moving
        permanently to DeadLetterJob (DLQ). Returns True if moved to DLQ/permanently failed.
        """
        await self._ack_processing_item(job_id, raw_msg=raw_msg)
        async with async_session_factory() as session:
            res = await session.execute(select(SystemJob).where(SystemJob.id == job_id))
            job = res.scalar_one_or_none()
            if not job:
                logger.error(f"Cannot fail non-existent SystemJob '{job_id}'.")
                return False

            job.retry_count += 1
            job.error_code = error_code
            job.last_error = error_message

            if retryable and job.retry_count < job.max_retries:
                job.status = "QUEUED"
                backoff_delay = min(300, 2 ** job.retry_count * 2)
                await session.commit()

                try:
                    r = await self.get_redis_client()
                    if r:
                        await r.rpush(self.queue_name, job.payload_json)
                    else:
                        payload = json.loads(job.payload_json or "{}")
                        self._fallback_queue_items.append(payload)
                except Exception:
                    payload = json.loads(job.payload_json or "{}")
                    self._fallback_queue_items.append(payload)
                logger.warning(
                    f"SystemJob '{job_id}' failed (Attempt {job.retry_count}/{job.max_retries}). Retrying in {backoff_delay}s.",
                    extra={"job_id": job_id}
                )
                return False

            # Exhausted retries or non-retryable -> Dead Letter Queue
            job.status = "FAILED"
            job.failed_at = datetime.utcnow()

            existing_dlq_res = await session.execute(select(DeadLetterJob).where(DeadLetterJob.job_id == job.id))
            if not existing_dlq_res.scalar_one_or_none():
                dlq = DeadLetterJob(
                    id=f"dlq_{uuid.uuid4().hex[:10]}",
                    job_id=job.id,
                    job_type=job.job_type,
                    content_id=job.content_id,
                    publication_id=job.publication_id,
                    attempts=job.retry_count,
                    error_code=error_code,
                    last_error=error_message,
                    failed_at=datetime.utcnow()
                )
                session.add(dlq)
            await session.commit()
            logger.error(f"SystemJob '{job_id}' permanently failed and moved to Dead Letter Queue (DLQ).", extra={"job_id": job_id})
            return True

    async def record_job_failure(
        self,
        job_id: str,
        error_message: str,
        error_code: str = "PROCESSING_FAILED",
        retryable: bool = True
    ) -> bool:
        """Alias for compatibility with failure tracking."""
        return await self.fail_job(
            job_id=job_id,
            error_message=error_message,
            error_code=error_code,
            retryable=retryable
        )

    async def detect_stale_jobs(self, timeout_minutes: int = 10) -> int:
        """Finds RUNNING jobs older than timeout_minutes and marks them STALE."""
        threshold = datetime.utcnow() - timedelta(minutes=timeout_minutes)
        async with async_session_factory() as session:
            res = await session.execute(
                select(SystemJob).where(
                    SystemJob.status == "RUNNING",
                    SystemJob.started_at <= threshold
                )
            )
            stale_jobs = res.scalars().all()
            for job in stale_jobs:
                job.status = "STALE"
            await session.commit()
            return len(stale_jobs)

    async def get_queue_metrics(self) -> Dict[str, Any]:
        """Calculates comprehensive queue metrics for telemetry and performance monitoring."""
        current_depth = await self.get_queue_depth()
        async with async_session_factory() as session:
            type_stmt = select(SystemJob.job_type, func.count()).where(SystemJob.status == "QUEUED").group_by(SystemJob.job_type)
            type_res = await session.execute(type_stmt)
            by_type = dict(type_res.all())

            oldest_stmt = select(func.min(SystemJob.queued_at)).where(SystemJob.status == "QUEUED")
            oldest_res = await session.execute(oldest_stmt)
            oldest_ts = oldest_res.scalar()
            oldest_age_sec = (datetime.utcnow() - oldest_ts).total_seconds() if oldest_ts else 0

            status_stmt = select(SystemJob.status, func.count()).group_by(SystemJob.status)
            status_res = await session.execute(status_stmt)
            by_status = dict(status_res.all())

            return {
                "queue_depth": current_depth,
                "max_queue_depth": settings.MAX_QUEUE_DEPTH,
                "oldest_job_age_seconds": round(oldest_age_sec, 1),
                "by_type": by_type,
                "by_status": by_status,
                "is_saturated": current_depth >= settings.MAX_QUEUE_DEPTH
            }


queue_service = QueueService()
