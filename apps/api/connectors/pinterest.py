from typing import Dict, Any, Optional, Tuple

from config import settings
from connectors.base import BasePlatformConnector, BaseOAuthProvider, PlatformCapabilities, not_implemented_response


class PinterestOAuthProvider(BaseOAuthProvider):
    """
    Placeholder OAuth provider for Pinterest API v5.
    Official endpoints when implemented:
      - Authorize: https://www.pinterest.com/oauth/
      - Token:     https://api.pinterest.com/v5/oauth/token (HTTP Basic Auth)
      - Scopes:    boards:read,pins:read,pins:write
    """
    platform_id = "pinterest"

    def is_configured(self) -> bool:
        return bool(settings.PINTEREST_APP_ID and settings.PINTEREST_APP_SECRET)

    def get_authorization_url(self, state: str, code_challenge: Optional[str] = None) -> str:
        return (
            f"https://www.pinterest.com/oauth/?client_id={settings.PINTEREST_APP_ID or ''}"
            f"&redirect_uri={settings.PINTEREST_REDIRECT_URI}&response_type=code"
            f"&scope=boards:read,pins:read,pins:write&state={state}"
        )

    async def exchange_code(self, code: str, code_verifier: Optional[str] = None) -> Dict[str, Any]:
        return not_implemented_response("pinterest", "oauth_exchange")

    async def refresh_token(self, refresh_token: str) -> Dict[str, Any]:
        return not_implemented_response("pinterest", "token_refresh")

    async def revoke_token(self, token: str) -> bool:
        return False

    async def fetch_account_info(self, access_token: str) -> Dict[str, Any]:
        return not_implemented_response("pinterest", "fetch_account")


class PinterestConnector(BasePlatformConnector):
    """
    Placeholder connector for Pinterest API v5 (POST https://api.pinterest.com/v5/pins).
    All publishing operations are explicitly disabled until OAuth token exchange,
    Board ID selection, and media upload/pin creation are implemented.
    """
    platform_id = "pinterest"
    platform_name = "Pinterest"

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
                "video_upload": "not_implemented",
                "image_upload": "not_implemented",
                "carousel_upload": "unsupported",
                "text_post": "unsupported",
                "analytics": "not_implemented",
            },
            limitations=[
                "Pinterest OAuth token exchange (/v5/oauth/token) and Pin creation (/v5/pins) are not implemented.",
                "Requires target Board selection (board_id) and public image URL or Pinterest video media registration."
            ],
            supported_aspect_ratios=["2:3", "9:16", "1:1"],
            max_description_length=500
        )

    def validate_metadata(self, metadata: Dict[str, Any]) -> Tuple[bool, Optional[str]]:
        desc = metadata.get("description") or ""
        if len(desc) > 500:
            return False, "Pinterest pin description exceeds 500 characters."
        return True, None


pinterest_oauth = PinterestOAuthProvider()
pinterest_connector = PinterestConnector()
