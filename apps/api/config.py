import os
import json
from typing import List, Optional, Union
from pydantic_settings import BaseSettings
from pydantic import Field, field_validator

INSECURE_DEFAULT_SECRETS = {
    "reflow_dev_secret_key_change_in_production_32b",
    "reflow_default_secret_key_32_bytes_len",
    "change_me_in_production",
    "changeme",
    "secret",
}


class Settings(BaseSettings):
    APP_NAME: str = "Reflow API"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = Field(default="development", description="development | production | test")
    DEPLOYMENT_MODE: str = Field(default="single_user", description="single_user | multi_user")
    DEBUG: bool = Field(default=False)
    HOST: str = Field(default="0.0.0.0")
    PORT: int = Field(default=8000)
    FRONTEND_URL: str = Field(
        default="http://localhost:3000",
        description="Public/local base URL of the Next.js frontend used for OAuth redirects"
    )

    # CORS
    CORS_ORIGINS: Union[List[str], str] = Field(
        default=["http://localhost:3000", "http://127.0.0.1:3000"]
    )

    @field_validator("CORS_ORIGINS", mode="before")
    def parse_cors_origins(cls, v):
        if isinstance(v, str):
            v_str = v.strip()
            if v_str.startswith("[") and v_str.endswith("]"):
                try:
                    return json.loads(v_str)
                except Exception:
                    pass
            return [origin.strip() for origin in v_str.split(",") if origin.strip()]
        return v

    # Database
    DATABASE_URL: str = Field(
        default="sqlite+aiosqlite:///./storage/reflow.db",
        description="Database connection URL (SQLite or PostgreSQL)"
    )

    # Storage & Upload Limits
    STORAGE_PROVIDER: str = Field(default="local", description="local | s3 | r2")
    STORAGE_DIR: str = Field(default="./storage", description="Base directory for local file storage")
    STORAGE_BUCKET: Optional[str] = None
    STORAGE_ACCESS_KEY: Optional[str] = None
    STORAGE_SECRET_KEY: Optional[str] = None
    PUBLIC_MEDIA_BASE_URL: Optional[str] = Field(
        default=None,
        description="Optional public HTTPS base URL for platforms requiring remote media pull (e.g., Instagram)"
    )
    MAX_UPLOAD_SIZE_MB: int = Field(default=500, description="Max upload size in Megabytes")
    STORAGE_WARNING_THRESHOLD_PERCENT: int = Field(default=85, description="Storage alert threshold percentage")

    # Queue / Cache (Redis)
    REDIS_URL: Optional[str] = Field(default="redis://localhost:6379/0")
    REDIS_MEDIA_QUEUE: str = Field(default="reflow:media_jobs")

    # Media Processing & Concurrency Configuration (Phase 21)
    MAX_MEDIA_RETRIES: int = Field(default=3, description="Maximum retry attempts for failed media processing")
    MEDIA_WORKER_CONCURRENCY: int = Field(default=2, description="Number of concurrent media worker tasks")
    AI_WORKER_CONCURRENCY: int = Field(default=3, description="Number of concurrent AI tasks")
    PUBLISH_WORKER_CONCURRENCY: int = Field(default=5, description="Number of concurrent publishing tasks")
    WEBHOOK_WORKER_CONCURRENCY: int = Field(default=5, description="Number of concurrent webhook delivery tasks")
    MAX_QUEUE_DEPTH: int = Field(default=100, description="Maximum pending jobs before backpressure 429/503 rejection")
    MAX_STORAGE_GB: float = Field(default=50.0, description="Maximum total storage quota in GB")
    TEMP_STORAGE_LIMIT_GB: float = Field(default=10.0, description="Maximum temporary file storage limit in GB")
    JOB_TIMEOUT_SECONDS: int = Field(default=600, description="Max execution timeout in seconds for queue jobs")
    FFMPEG_TIMEOUT_SECONDS: int = Field(default=300, description="Max execution timeout in seconds for FFmpeg process")
    AI_TIMEOUT_SECONDS: int = Field(default=60, description="Max execution timeout in seconds for AI requests")
    DB_POOL_SIZE: int = Field(default=20, description="Database async connection pool size")
    DB_MAX_OVERFLOW: int = Field(default=10, description="Database async connection pool max overflow")
    DB_POOL_TIMEOUT: int = Field(default=30, description="Database connection pool checkout timeout")
    DB_POOL_RECYCLE: int = Field(default=1800, description="Database connection pool recycle time in seconds")
    MAX_BULK_OPERATION_SIZE: int = Field(default=50, description="Maximum bulk operation batch size")
    FFMPEG_PATH: str = Field(default="ffmpeg", description="Path to ffmpeg binary")
    FFPROBE_PATH: str = Field(default="ffprobe", description="Path to ffprobe binary")
    FFMPEG_THREADS: int = Field(default=2, description="Maximum CPU threads allocated to local FFmpeg tasks")

    # AI Providers (Bring Your Own Key)
    GEMINI_API_KEY: Optional[str] = None
    OPENAI_API_KEY: Optional[str] = None
    ANTHROPIC_API_KEY: Optional[str] = None

    # Security & Credential Encryption
    ENCRYPTION_SECRET: str = Field(
        default="reflow_dev_secret_key_change_in_production_32b",
        description="Master server key used to encrypt OAuth tokens at rest"
    )
    ENCRYPTION_SECRET_PREVIOUS: Optional[str] = Field(
        default=None,
        description="Optional comma-separated previous ENCRYPTION_SECRET values for zero-downtime key rotation"
    )
    RATE_LIMIT_PER_MINUTE: int = Field(default=60, description="Rate limit per IP for expensive endpoints")

    # Observability
    LOG_LEVEL: str = Field(default="INFO", description="DEBUG | INFO | WARNING | ERROR")
    METRICS_ENABLED: bool = Field(default=True, description="Enable system metrics endpoints")

    # Platform API Version Pins
    META_GRAPH_API_VERSION: str = Field(
        default="v25.0",
        description="Meta Graph API version for Instagram & Facebook connectors"
    )
    LINKEDIN_API_VERSION: str = Field(
        default="202601",
        description="LinkedIn REST API YYYYMM version header"
    )

    # Platform App OAuth Credentials (Configured by self-hosted admin)
    YOUTUBE_CLIENT_ID: Optional[str] = None
    YOUTUBE_CLIENT_SECRET: Optional[str] = None
    YOUTUBE_REDIRECT_URI: str = Field(
        default="http://localhost:8000/api/connections/youtube/callback",
        description="OAuth 2.0 callback redirect URI for Google/YouTube"
    )
    YOUTUBE_SCOPES: List[str] = Field(
        default=[
            "https://www.googleapis.com/auth/youtube.upload",
            "https://www.googleapis.com/auth/youtube.readonly",
            "https://www.googleapis.com/auth/userinfo.profile"
        ]
    )

    # Meta (Instagram & Facebook)
    META_CLIENT_ID: Optional[str] = None
    META_CLIENT_SECRET: Optional[str] = None
    INSTAGRAM_REDIRECT_URI: str = Field(
        default="http://localhost:8000/api/connections/instagram/callback",
        description="OAuth 2.0 callback redirect URI for Instagram"
    )
    INSTAGRAM_SCOPES: List[str] = Field(
        default=[
            "instagram_basic",
            "instagram_content_publish",
            "pages_show_list",
            "pages_read_engagement"
        ]
    )
    FACEBOOK_REDIRECT_URI: str = Field(
        default="http://localhost:8000/api/connections/facebook/callback",
        description="OAuth 2.0 callback redirect URI for Facebook Pages"
    )
    FACEBOOK_SCOPES: List[str] = Field(
        default=[
            "pages_manage_posts",
            "pages_read_engagement",
            "pages_show_list",
            "publish_video"
        ]
    )

    # LinkedIn
    LINKEDIN_CLIENT_ID: Optional[str] = None
    LINKEDIN_CLIENT_SECRET: Optional[str] = None
    LINKEDIN_REDIRECT_URI: str = Field(
        default="http://localhost:8000/api/connections/linkedin/callback",
        description="OAuth 2.0 callback redirect URI for LinkedIn"
    )
    LINKEDIN_SCOPES: List[str] = Field(
        default=[
            "openid",
            "profile",
            "email",
            "w_member_social"
        ]
    )

    # X / Twitter
    X_CLIENT_ID: Optional[str] = None
    X_CLIENT_SECRET: Optional[str] = None
    X_REDIRECT_URI: str = Field(
        default="http://localhost:8000/api/connections/x/callback",
        description="OAuth 2.0 callback redirect URI for X (Twitter)"
    )
    X_SCOPES: List[str] = Field(
        default=[
            "tweet.read",
            "tweet.write",
            "users.read",
            "offline.access"
        ]
    )

    # TikTok
    TIKTOK_CLIENT_KEY: Optional[str] = None
    TIKTOK_CLIENT_SECRET: Optional[str] = None
    TIKTOK_REDIRECT_URI: str = Field(
        default="http://localhost:8000/api/connections/tiktok/callback",
        description="OAuth 2.0 callback redirect URI for TikTok"
    )
    TIKTOK_SCOPES: List[str] = Field(
        default=["user.info.basic", "video.upload", "video.publish"]
    )

    # Pinterest
    PINTEREST_APP_ID: Optional[str] = None
    PINTEREST_APP_SECRET: Optional[str] = None
    PINTEREST_REDIRECT_URI: str = Field(
        default="http://localhost:8000/api/connections/pinterest/callback"
    )

    # Threads
    THREADS_APP_ID: Optional[str] = None
    THREADS_APP_SECRET: Optional[str] = None
    THREADS_REDIRECT_URI: str = Field(
        default="http://localhost:8000/api/connections/threads/callback"
    )

    # Phase 9: Scheduler Engine Configuration
    SCHEDULER_MIN_LEAD_SECONDS: int = Field(
        default=60,
        description="Minimum seconds required between current time and scheduled time"
    )
    SCHEDULER_POLL_INTERVAL_SECONDS: float = Field(
        default=5.0,
        description="Tick frequency in seconds for scheduler daemon to claim due publications"
    )
    SCHEDULER_CLAIM_LEASE_SECONDS: int = Field(
        default=120,
        description="Lease timeout before a claimed publication is considered stale and recovered"
    )
    SCHEDULER_MISSED_POLICY: str = Field(
        default="EXECUTE_IMMEDIATELY",
        description="Policy for missed publications on recovery: 'EXECUTE_IMMEDIATELY' | 'MARK_FAILED'"
    )

    # Phase 10: Analytics & Performance Intelligence Configuration
    ANALYTICS_SYNC_INTERVAL_MINUTES: int = Field(
        default=60,
        description="Interval in minutes for scheduler to sweep and queue metrics sync for active publications"
    )
    ANALYTICS_STALE_AFTER_HOURS: int = Field(
        default=24,
        description="Hours after which an analytics snapshot is marked stale in UI"
    )
    MIN_ANALYTICS_SAMPLE_SIZE: int = Field(
        default=50,
        description="Minimum views/impressions threshold before declaring top-performing rank"
    )
    ANALYTICS_REFRESH_COOLDOWN_SECONDS: int = Field(
        default=60,
        description="Cooldown in seconds between manual user-initiated analytics refresh requests"
    )

    # Phase 11: Content Intelligence & Recommendation Configuration
    MIN_RECOMMENDATION_SAMPLES: int = Field(
        default=5,
        description="Minimum publication samples required to produce account-specific recommendations"
    )
    INTELLIGENCE_STALE_AFTER_HOURS: int = Field(
        default=24,
        description="Hours after which intelligence insights are considered stale"
    )
    OUTLIER_TRIM_PERCENTILE: float = Field(
        default=0.05,
        description="Fraction of top and bottom performance distribution to trim for robust baseline calculation"
    )

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"


settings = Settings()


def validate_secrets():
    """Validates critical security secret strength and production configuration."""
    if settings.ENVIRONMENT.lower() == "production":
        secret_val = (settings.ENCRYPTION_SECRET or "").strip()
        if not secret_val or secret_val in INSECURE_DEFAULT_SECRETS or len(secret_val) < 32:
            raise ValueError(
                "CRITICAL SECURITY ERROR: In production mode, ENCRYPTION_SECRET must be set "
                "to a custom secret key at least 32 characters long. Refusing to start."
            )

        db_url = (settings.DATABASE_URL or "").strip()
        if ":reflow_password@" in db_url:
            raise ValueError(
                "CRITICAL SECURITY ERROR: In production mode, DATABASE_URL cannot use the default "
                "development password 'reflow_password'. Refusing to start."
            )

        cors_list = settings.CORS_ORIGINS if isinstance(settings.CORS_ORIGINS, list) else [settings.CORS_ORIGINS]
        if "*" in [c.strip() for c in cors_list]:
            raise ValueError(
                "CRITICAL SECURITY ERROR: In production mode, wildcard '*' in CORS_ORIGINS is disallowed."
            )


# Execute secret validation
validate_secrets()

# Ensure local storage directory exists
os.makedirs(settings.STORAGE_DIR, exist_ok=True)
