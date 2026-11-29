import os
from sqlalchemy import inspect, text
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from config import settings
from utils.logging import get_logger

logger = get_logger("Database")

Base = declarative_base()

# Support SQLite and PostgreSQL connection strings
db_url = settings.DATABASE_URL
if db_url.startswith("sqlite") and not db_url.startswith("sqlite+aiosqlite"):
    db_url = db_url.replace("sqlite://", "sqlite+aiosqlite://")
elif db_url.startswith("postgres://"):
    db_url = db_url.replace("postgres://", "postgresql+asyncpg://")
elif db_url.startswith("postgresql://") and not db_url.startswith("postgresql+asyncpg"):
    db_url = db_url.replace("postgresql://", "postgresql+asyncpg://")

engine_kwargs = {
    "echo": settings.DEBUG,
    "future": True
}
if not db_url.startswith("sqlite"):
    engine_kwargs.update({
        "pool_size": settings.DB_POOL_SIZE,
        "max_overflow": settings.DB_MAX_OVERFLOW,
        "pool_timeout": settings.DB_POOL_TIMEOUT,
        "pool_recycle": settings.DB_POOL_RECYCLE,
    })

engine = create_async_engine(db_url, **engine_kwargs)

async_session_factory = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False
)


async def get_db():
    """FastAPI dependency yielding an async database session."""
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


def _dialect_col_def(col_def: str, dialect_name: str) -> str:
    """Normalizes column DDL types/defaults across SQLite and PostgreSQL."""
    if dialect_name == "postgresql":
        normalized = col_def.replace("DATETIME", "TIMESTAMP")
        normalized = normalized.replace("BOOLEAN DEFAULT 1", "BOOLEAN DEFAULT TRUE")
        normalized = normalized.replace("BOOLEAN DEFAULT 0", "BOOLEAN DEFAULT FALSE")
        return normalized
    return col_def


def _apply_safe_schema_migrations(sync_conn) -> None:
    """
    Inspects existing tables and adds only missing columns using dialect-safe DDL.
    Avoids failed ALTER statements that would abort PostgreSQL transactions.
    """
    inspector = inspect(sync_conn)
    dialect_name = sync_conn.dialect.name
    existing_tables = set(inspector.get_table_names())

    migrations = [
        ("clips", "caption_style", "VARCHAR(64) DEFAULT 'BOLD_PUNCH'"),
        ("clips", "caption_enabled", "BOOLEAN DEFAULT 1"),
        ("clips", "highlight_keywords_json", "TEXT DEFAULT '[]'"),
        ("clips", "caption_custom_settings_json", "TEXT DEFAULT '{}'"),
        ("clip_variants", "has_captions", "BOOLEAN DEFAULT 0"),
        ("clip_variants", "caption_style", "VARCHAR(64)"),
        ("platform_connections", "platform", "VARCHAR(32) DEFAULT 'youtube'"),
        ("platform_connections", "account_name", "VARCHAR(128) DEFAULT ''"),
        ("platform_connections", "external_account_id", "VARCHAR(128)"),
        ("platform_connections", "status", "VARCHAR(32) DEFAULT 'CONNECTED'"),
        ("platform_connections", "access_token_encrypted", "TEXT"),
        ("platform_connections", "refresh_token_encrypted", "TEXT"),
        ("platform_connections", "token_expires_at", "DATETIME"),
        ("platform_connections", "scopes_json", "TEXT DEFAULT '[]'"),
        ("platform_connections", "metadata_json", "TEXT DEFAULT '{}'"),
        ("publications", "scheduled_at", "DATETIME"),
        ("publications", "timezone", "VARCHAR(64)"),
        ("publications", "claimed_at", "DATETIME"),
        ("publications", "claim_owner", "VARCHAR(64)"),
        ("publications", "cancelled_at", "DATETIME"),
        ("publications", "failed_at", "DATETIME"),
        ("publications", "analytics_status", "VARCHAR(32) DEFAULT 'NOT_SYNCED'"),
        ("publications", "last_analytics_sync_at", "DATETIME"),
        ("publications", "analytics_error_code", "VARCHAR(64)"),
        ("publications", "analytics_error_message", "TEXT"),
        ("experiments", "name", "VARCHAR(255)"),
        ("experiments", "description", "TEXT"),
        ("experiments", "scope", "VARCHAR(64)"),
        ("experiments", "platform", "VARCHAR(32)"),
        ("experiments", "started_at", "DATETIME"),
        ("experiments", "ended_at", "DATETIME"),
        ("experiments", "minimum_sample_size", "INTEGER DEFAULT 5"),
        ("experiments", "primary_metric", "VARCHAR(64) DEFAULT 'engagement_rate'"),
        ("experiments", "secondary_metrics", "TEXT DEFAULT '[]'"),
        ("experiments", "confidence_level", "FLOAT DEFAULT 0.95"),
        ("experiments", "winner_variant_id", "VARCHAR(64)"),
        ("experiments", "conclusion", "TEXT"),
        ("experiments", "created_by", "VARCHAR(64)"),
        ("experiments", "recommendation_id", "VARCHAR(64)"),
        ("workflows", "source_id", "VARCHAR(64)"),
        ("workflows", "mode", "VARCHAR(32) DEFAULT 'AUTOMATIC'"),
        ("workflows", "filters_json", "TEXT DEFAULT '{}'"),
        ("workflows", "actions_config_json", "TEXT DEFAULT '{}'"),
        ("workflows", "destinations_json", "TEXT DEFAULT '[]'"),
        ("workflows", "drip_config_json", "TEXT DEFAULT '{}'"),
        ("workflows", "last_run_at", "DATETIME"),
        ("workflows", "execution_count", "INTEGER DEFAULT 0"),
        # Phase 26 remediation columns
        ("workflow_executions", "stage", "VARCHAR(64) DEFAULT 'CREATED'"),
        ("workflow_executions", "idempotency_key", "VARCHAR(128)"),
        ("workflow_executions", "variant_id", "VARCHAR(64)"),
        ("workflow_executions", "publication_ids_json", "TEXT DEFAULT '[]'"),
        ("workflow_executions", "job_ids_json", "TEXT DEFAULT '[]'"),
        ("workflow_executions", "updated_at", "DATETIME"),
        ("jobs", "publication_id", "VARCHAR(64)"),
    ]

    columns_cache = {}
    for tbl, col, col_def in migrations:
        if tbl not in existing_tables:
            continue
        if tbl not in columns_cache:
            columns_cache[tbl] = {c["name"] for c in inspector.get_columns(tbl)}
        if col not in columns_cache[tbl]:
            ddl_type = _dialect_col_def(col_def, dialect_name)
            sync_conn.execute(text(f"ALTER TABLE {tbl} ADD COLUMN {col} {ddl_type}"))
            columns_cache[tbl].add(col)

    indexes = [
        ("ix_publications_status_scheduled_at", "publications", "status, scheduled_at"),
        ("ix_snapshots_pub_captured", "post_metric_snapshots", "publication_id, captured_at"),
        ("ix_snapshots_platform_captured", "post_metric_snapshots", "platform, captured_at"),
        ("ix_insights_type_scope", "performance_insights", "type, scope"),
        ("ix_patterns_type_feature", "content_patterns", "pattern_type, feature_name"),
        ("ix_recs_type_status", "content_recommendations", "type, status"),
        ("ix_exp_status", "experiments", "status"),
        ("ix_variants_experiment", "experiment_variants", "experiment_id"),
        ("ix_results_experiment", "experiment_results", "experiment_id"),
        ("ix_experiments_recommendation", "experiments", "recommendation_id"),
        ("ix_quality_checks_content_status", "quality_checks", "content_id, status"),
        ("ix_gov_results_content", "governance_results", "content_id"),
        ("ix_workflow_executions_idempotency", "workflow_executions", "idempotency_key"),
        ("ix_jobs_publication_id", "jobs", "publication_id"),
    ]
    for idx_name, tbl_name, cols in indexes:
        if tbl_name in existing_tables:
            sync_conn.execute(text(f"CREATE INDEX IF NOT EXISTS {idx_name} ON {tbl_name} ({cols})"))


async def init_db():
    """Initializes database schema tables and runs safe dialect-aware column migrations."""
    from models.entities import (
        AutomationRule, AutomationExecution, AutomationActionExecution,
        GovernancePolicy, BrandProfile, QualityCheck, ContentClaim, GovernanceOverride, GovernanceResult, Notification,
        PluginConfiguration, WebhookEndpoint, APIKey, PluginInstallation, PluginAuditLog,
        SystemJob, DeadLetterJob, Incident, IncidentEvent, SystemEvent, AlertRule, HealthHistory, WorkerHeartbeat, IdempotencyRecord,
        InboundSource, SourceFeedItem, Workflow, WorkflowExecution, AudiogramTemplate, OAuthState, TmpFileRecord
    )
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
            await conn.run_sync(_apply_safe_schema_migrations)

        logger.info("Database schema initialized and verified successfully.")
    except Exception as e:
        logger.error(f"Database initialization failed: {e}")
        raise
