from typing import Dict, Any, Optional, Tuple

from config import settings
from connectors.base import BasePlatformConnector, BaseOAuthProvider, PlatformCapabilities, not_implemented_response


class ThreadsOAuthProvider(BaseOAuthProvider):
    """
    Placeholder OAuth provider for Meta Threads API.
    Official endpoints when implemented:
      - Authorize: https://threads.net/oauth/authorize
      - Token:     POST https://graph.threads.net/oauth/access_token
      - Long-lived: GET https://graph.threads.net/access_token?grant_type=th_exchange_token
    """
    platform_id = "threads"

    def is_configured(self) -> bool:
        return bool(settings.THREADS_APP_ID and settings.THREADS_APP_SECRET)

    def get_authorization_url(self, state: str, code_challenge: Optional[str] = None) -> str:
        return (
            f"https://threads.net/oauth/authorize?client_id={settings.THREADS_APP_ID or ''}"
            f"&redirect_uri={settings.THREADS_REDIRECT_URI}&scope=threads_basic,threads_content_publish"
            f"&response_type=code&state={state}"
        )

    async def exchange_code(self, code: str, code_verifier: Optional[str] = None) -> Dict[str, Any]:
        return not_implemented_response("threads", "oauth_exchange")

    async def refresh_token(self, refresh_token: str) -> Dict[str, Any]:
        return not_implemented_response("threads", "token_refresh")

    async def revoke_token(self, token: str) -> bool:
        return False

    async def fetch_account_info(self, access_token: str) -> Dict[str, Any]:
        return not_implemented_response("threads", "fetch_account")


class ThreadsConnector(BasePlatformConnector):
    """
    Placeholder connector for Meta Threads API (https://graph.threads.net/v1.0/{user_id}/threads).
    All publishing operations are explicitly disabled until OAuth exchange and
    2-step Threads container publishing are implemented.
    """
    platform_id = "threads"
    platform_name = "Threads"

    def get_capabilities(self) -> PlatformCapabilities:
        return PlatformCapabilities(
            video_upload=False,
            image_upload=False,
            carousel_upload=False,
            text_post=False,
            scheduled_publish=False,
            supports_analytics=False,
            oauth_implemented=False,
            implementation_status="placeholder",
            live_verified=False,
            capability_statuses={
                "oauth": "placeholder",
                "text_post": "not_implemented",
                "image_upload": "not_implemented",
                "video_upload": "not_implemented",
                "carousel_upload": "not_implemented",
                "analytics": "not_implemented",
            },
            limitations=[
                "Threads OAuth token exchange (graph.threads.net/oauth/access_token) and 2-step container publishing are not implemented.",
                "Media posts require publicly accessible HTTPS media URLs."
            ],
            supported_aspect_ratios=["1:1", "9:16", "16:9"],
            max_description_length=500
        )

    def validate_metadata(self, metadata: Dict[str, Any]) -> Tuple[bool, Optional[str]]:
        desc = metadata.get("description") or metadata.get("caption") or ""
        if len(desc) > 500:
            return False, "Threads post text exceeds 500 characters."
        return True, None


threads_oauth = ThreadsOAuthProvider()
threads_connector = ThreadsConnector()
