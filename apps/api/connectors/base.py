from abc import ABC, abstractmethod
from typing import Dict, Any, List, Optional, Tuple
from dataclasses import dataclass, field


@dataclass
class PlatformCapabilities:
    video_upload: bool = False
    image_upload: bool = False
    carousel_upload: bool = False
    text_post: bool = False
    scheduled_publish: bool = False
    supports_analytics: bool = False
    oauth_implemented: bool = True
    implementation_status: str = "placeholder"  # implemented | partial | placeholder | live_verified
    live_verified: bool = False
    capability_statuses: Dict[str, str] = field(default_factory=dict)
    limitations: List[str] = field(default_factory=list)
    supported_metrics: List[str] = field(default_factory=list)
    supported_aspect_ratios: List[str] = field(default_factory=lambda: ["16:9", "9:16", "1:1", "4:5"])
    supported_containers: List[str] = field(default_factory=lambda: ["mp4", "mov"])
    max_video_size_mb: int = 500
    max_title_length: int = 100
    max_description_length: int = 5000
    max_images_per_carousel: int = 10

    def to_capability_list(self) -> List[str]:
        """Returns the list of operations genuinely supported by this connector."""
        caps: List[str] = []
        if self.video_upload:
            caps.append("video_upload")
        if self.image_upload:
            caps.append("image_upload")
        if self.carousel_upload:
            caps.append("carousel_upload")
        if self.text_post:
            caps.append("text_post")
        if self.scheduled_publish:
            caps.append("scheduled_publish")
        return caps


class BaseOAuthProvider(ABC):
    """Abstract base class for OAuth 2.0 account authentication."""
    platform_id: str

    def is_configured(self) -> bool:
        """Returns True when required client credentials are configured."""
        return True

    @abstractmethod
    def get_authorization_url(self, state: str, code_challenge: Optional[str] = None) -> str:
        """Constructs and returns the OAuth consent screen URL."""
        pass

    @abstractmethod
    async def exchange_code(self, code: str, code_verifier: Optional[str] = None) -> Dict[str, Any]:
        """Exchanges an authorization code for access and refresh tokens."""
        pass

    @abstractmethod
    async def refresh_token(self, refresh_token: str) -> Dict[str, Any]:
        """Refreshes an expired access token."""
        pass

    @abstractmethod
    async def revoke_token(self, token: str) -> bool:
        """Revokes credentials on the external platform."""
        pass

    @abstractmethod
    async def fetch_account_info(self, access_token: str) -> Dict[str, Any]:
        """Fetches account identity, channel/handle name, and avatar URL."""
        pass


class BasePlatformConnector(ABC):
    """Abstract base class for social media publishing connectors."""
    platform_id: str
    platform_name: str

    @abstractmethod
    def get_capabilities(self) -> PlatformCapabilities:
        """Returns the declared platform capabilities."""
        pass

    @abstractmethod
    def validate_metadata(self, metadata: Dict[str, Any]) -> Tuple[bool, Optional[str]]:
        """Pre-validates title, description, tags, and parameters."""
        pass

    async def publish_video(
        self,
        video_path: str,
        metadata: Dict[str, Any],
        access_token: str,
        progress_callback: Optional[Any] = None
    ) -> Dict[str, Any]:
        """Publishes a real video file to the platform and returns external IDs."""
        return not_implemented_response(self.platform_id, "video_upload")

    async def publish_image(
        self,
        image_path: str,
        metadata: Dict[str, Any],
        access_token: str
    ) -> Dict[str, Any]:
        """Publishes a single image post to the platform."""
        return not_implemented_response(self.platform_id, "image_upload")

    async def publish_carousel(
        self,
        image_paths: List[str],
        metadata: Dict[str, Any],
        access_token: str
    ) -> Dict[str, Any]:
        """Publishes a multi-image carousel post to the platform."""
        return not_implemented_response(self.platform_id, "carousel_upload")

    async def publish_text(
        self,
        metadata: Dict[str, Any],
        access_token: str
    ) -> Dict[str, Any]:
        """Publishes a text/status post to the platform."""
        return not_implemented_response(self.platform_id, "text_post")

    async def reconcile_publication(
        self,
        external_post_id: str,
        access_token: str
    ) -> Optional[Dict[str, Any]]:
        """
        Queries the remote platform to reconcile the true status of an in-flight
        or previously created publication. Returns None if not supported.
        """
        return None

    async def get_post_metrics(
        self,
        external_post_id: str,
        access_token: str
    ) -> Optional[Dict[str, Any]]:
        """
        Fetches live post metrics from the platform API.
        Returns a dict of raw provider metrics, or None if analytics are not supported.
        """
        return None


def not_implemented_response(platform: str, operation: str) -> Dict[str, Any]:
    return {
        "status": "not_implemented",
        "platform": platform,
        "operation": operation,
        "message": f"Real {platform} {operation} integration is not implemented yet."
    }


def validate_publish_result(platform: str, result: Any) -> Dict[str, Any]:
    """
    Strictly validates a connector publish response before allowing a Publication
    to transition to PUBLISHED or PUBLISHING.
    """
    if not isinstance(result, dict):
        raise ValueError(f"Invalid response type from {platform} connector: expected dict.")

    status_val = str(result.get("status") or "").strip().lower()
    if status_val == "not_implemented":
        raise NotImplementedError(
            result.get("message") or f"{platform} operation is not implemented."
        )

    if status_val not in ("published", "processing"):
        raise ValueError(
            f"{platform} connector returned unconfirmed status '{status_val or 'missing'}'."
        )

    ext_id = result.get("external_post_id")
    if not isinstance(ext_id, str) or not ext_id.strip() or ext_id.strip().lower() in ("none", "null"):
        raise ValueError(
            f"{platform} connector did not return a valid external_post_id."
        )

    ext_url = result.get("external_url")
    if ext_url is not None:
        if not isinstance(ext_url, str) or not ext_url.startswith("https://"):
            raise ValueError(f"{platform} connector returned an invalid external_url '{ext_url}'.")
        if "/@creator/" in ext_url:
            raise ValueError(f"{platform} connector returned a placeholder external_url '{ext_url}'.")

    return result
