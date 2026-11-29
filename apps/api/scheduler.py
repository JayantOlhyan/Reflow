import asyncio
import os
import sys
import uuid
from datetime import datetime, timedelta
from sqlalchemy import select

sys.path.append(os.path.dirname(__file__))

from config import settings
from database import init_db, async_session_factory
from models.entities import WorkerHeartbeat
from services.scheduler_service import scheduler_service
from services.workflow_engine_service import workflow_engine_service
from utils.logging import get_logger

logger = get_logger("SchedulerDaemon")


async def _persist_scheduler_heartbeat():
    """Persists scheduler liveness in WorkerHeartbeat table for cross-process /health reporting."""
    try:
        async with async_session_factory() as session:
            res = await session.execute(
                select(WorkerHeartbeat).where(WorkerHeartbeat.worker_id == scheduler_service.instance_id)
            )
            hb = res.scalar_one_or_none()
            now = datetime.utcnow()
            if hb:
                hb.status = "RUNNING"
                hb.last_heartbeat = now
            else:
                hb = WorkerHeartbeat(
                    id=f"hb_{uuid.uuid4().hex[:10]}",
                    worker_id=scheduler_service.instance_id,
                    worker_type="SCHEDULER",
                    status="RUNNING",
                    last_heartbeat=now
                )
                session.add(hb)
            await session.commit()
    except Exception as e:
        logger.debug(f"Scheduler heartbeat persist notice: {e}")


async def run_scheduler():
    """Continuous background scheduler daemon loop."""
    logger.info(
        f"Starting Reflow Content Scheduler daemon (Instance: {scheduler_service.instance_id}, "
        f"Interval: {settings.SCHEDULER_POLL_INTERVAL_SECONDS}s)..."
    )
    await init_db()

    last_analytics_sweep = datetime.utcnow() - timedelta(minutes=settings.ANALYTICS_SYNC_INTERVAL_MINUTES)
    last_intelligence_sweep = datetime.utcnow() - timedelta(hours=settings.INTELLIGENCE_STALE_AFTER_HOURS)
    last_experiment_sweep = datetime.utcnow() - timedelta(minutes=15)
    last_source_poll = datetime.utcnow() - timedelta(minutes=5)

    while True:
        try:
            scheduler_service.record_heartbeat()
            await _persist_scheduler_heartbeat()

            # 1. Recover stale claims from any crashed scheduler instances
            await scheduler_service.recover_stale_claims()

            # 2. Recover any QUEUED publications missing an active worker job
            await scheduler_service.recover_orphaned_queued_publications()

            # 3. Recover stale workflows & reconcile workflow execution terminal states
            await workflow_engine_service.recover_stale_executions()
            await workflow_engine_service.reconcile_workflow_executions()

            # 4. Atomically claim due publications
            claimed_ids = await scheduler_service.claim_due_publications(limit=50)

            # 5. Dispatch claimed publications to publishing worker queue
            if claimed_ids:
                dispatched = await scheduler_service.dispatch_claimed_publications(claimed_ids)
                logger.info(f"Dispatched {dispatched} due publication(s) to publishing worker queue.")

            # 6. Periodic analytics sync sweep
            now_utc = datetime.utcnow()
            if (now_utc - last_analytics_sweep).total_seconds() >= (settings.ANALYTICS_SYNC_INTERVAL_MINUTES * 60):
                from services.analytics_service import analytics_service
                logger.info("Executing scheduled analytics sync sweep for published posts...")
                await analytics_service.backfill_analytics(limit=50)
                last_analytics_sweep = now_utc

            # 7. Periodic intelligence pattern analysis sweep
            if (now_utc - last_intelligence_sweep).total_seconds() >= (settings.INTELLIGENCE_STALE_AFTER_HOURS * 3600):
                from services.intelligence_service import intelligence_service
                logger.info("Executing scheduled content intelligence analysis sweep...")
                await intelligence_service.run_full_analysis()
                last_intelligence_sweep = now_utc

            # 8. Periodic experiment evaluation sweep (every 15 minutes)
            if (now_utc - last_experiment_sweep).total_seconds() >= (15 * 60):
                from models.entities import Experiment, Job
                from services.queue_service import queue_service
                logger.info("Executing scheduled content experiments evaluation sweep...")
                async with async_session_factory() as session:
                    res = await session.execute(select(Experiment).where(Experiment.status == "RUNNING"))
                    running_exps = res.scalars().all()
                    for exp in running_exps:
                        job_id = f"job_exp_{uuid.uuid4().hex[:8]}"
                        eval_job = Job(
                            id=job_id,
                            type="EXPERIMENT_EVALUATION",
                            status="QUEUED",
                            created_at=datetime.utcnow()
                        )
                        session.add(eval_job)
                        await session.commit()
                        await queue_service.enqueue_media_job(
                            job_id=job_id,
                            job_type="EXPERIMENT_EVALUATION",
                            experiment_id=exp.id
                        )
                last_experiment_sweep = now_utc

            # 9. Periodic Inbound Sources polling sweep (every 5 minutes)
            if (now_utc - last_source_poll).total_seconds() >= (5 * 60):
                from models.entities import InboundSource, Workflow
                from services.source_ingestion_service import source_ingestion_service
                logger.info("Executing scheduled inbound sources polling sweep...")
                async with async_session_factory() as session:
                    res = await session.execute(select(InboundSource).where(InboundSource.is_active == True))
                    active_sources = res.scalars().all()
                    for src in active_sources:
                        try:
                            poll_res = await source_ingestion_service.poll_source(session, src.id)
                            for ingested in poll_res.get("ingested_items", []):
                                wf_stmt = select(Workflow).where(
                                    Workflow.source_id == src.id,
                                    Workflow.active == True
                                )
                                workflows = (await session.execute(wf_stmt)).scalars().all()
                                for wf in workflows:
                                    try:
                                        await workflow_engine_service.execute_workflow(
                                            session,
                                            wf.id,
                                            content_id=ingested["content_id"],
                                            feed_item_id=ingested["feed_item_id"]
                                        )
                                    except Exception as wf_err:
                                        logger.error(f"Error executing workflow '{wf.name}': {wf_err}")
                        except Exception as poll_err:
                            logger.error(f"Error polling source '{src.name}': {poll_err}")
                last_source_poll = now_utc

            await asyncio.sleep(settings.SCHEDULER_POLL_INTERVAL_SECONDS)

        except asyncio.CancelledError:
            logger.info("Scheduler daemon shutting down gracefully.")
            break
        except Exception as e:
            logger.error(f"Unexpected error in scheduler loop: {e}")
            await asyncio.sleep(settings.SCHEDULER_POLL_INTERVAL_SECONDS)


if __name__ == "__main__":
    asyncio.run(run_scheduler())
