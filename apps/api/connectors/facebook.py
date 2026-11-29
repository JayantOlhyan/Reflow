import os
import urllib.parse
from typing import Dict, Any, List, Optional, Tuple
import httpx

from config import settings
from connectors.base import BasePlatformConnector, BaseOAuthProvider, PlatformCapabilities
from utils.logging import get_logger

logger = get_logger("FacebookConnector")


class FacebookOAuthProvider(BaseOAuthProvider):
    platform_id = "facebook"

    @property
    def client_id(self) -> str:
        return settings.META_CLIENT_ID or ""

    @property
    def client_secret(self) -> str:
        return settings.META_CLIENT_SECRET or ""

    @property
    def redirect_uri(self) -> str:
        return settings.FACEBOOK_REDIRECT_URI

    @property
    def scopes(self) -> List[str]:
        return settings.FACEBOOK_SCOPES

    @property
    def graph_version(self) -> str:
        return settings.META_GRAPH_API_VERSION

    def is_configured(self) -> bool:
        return bool(self.client_id and self.client_secret)

    def get_authorization_url(self, state: str, code_challenge: Optional[str] = None) -> str:
        params = {
            "client_id": self.client_id,
            "redirect_uri": self.redirect_uri,
            "response_type": "code",
            "scope": ",".join(self.scopes),
            "state": state
        }
        return f"https://www.facebook.com/{self.graph_version}/dialog/oauth?{urllib.parse.urlencode(params)}"

    async def exchange_code(self, code: str, code_verifier: Optional[str] = None) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(
                f"https://graph.facebook.com/{self.graph_version}/oauth/access_token",
                params={
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "redirect_uri": self.redirect_uri,
                    "code": code
                }
            )
            if resp.status_code != 200:
                raise ValueError(f"Facebook OAuth exchange failed ({resp.status_code})")
            data = resp.json()
            if not data.get("access_token"):
                raise ValueError("Facebook OAuth response missing access_token.")
            return data

    async def refresh_token(self, refresh_token: str) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(
                f"https://graph.facebook.com/{self.graph_version}/oauth/access_token",
                params={
                    "grant_type": "fb_exchange_token",
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "fb_exchange_token": refresh_token
                }
            )
            if resp.status_code != 200:
                raise ValueError(f"Facebook token refresh failed: {resp.status_code}")
            data = resp.json()
            if not data.get("access_token"):
                raise ValueError("Facebook token refresh response missing access_token.")
            return data

    async def revoke_token(self, token: str) -> bool:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.delete(
                    f"https://graph.facebook.com/{self.graph_version}/me/permissions",
                    params={"access_token": token}
                )
                return resp.status_code == 200
        except Exception:
            return False

    async def fetch_account_info(self, access_token: str) -> Dict[str, Any]:
        """Fetches Facebook Page identity and Page Access Token for posting."""
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(
                f"https://graph.facebook.com/{self.graph_version}/me/accounts",
                params={"fields": "id,name,access_token,picture", "access_token": access_token}
            )
            if resp.status_code != 200:
                raise ValueError(f"Failed to fetch Facebook Pages: {resp.status_code}")

            data = resp.json().get("data", [])
            if not data:
                raise ValueError("No manageable Facebook Page found for this Meta account.")

            page = data[0]
            page_id = page.get("id", "")
            if not page_id:
                raise ValueError("Facebook Page response missing page ID.")
            name = page.get("name", "Facebook Page")
            avatar = page.get("picture", {}).get("data", {}).get("url", "")
            page_token = page.get("access_token")

            return {
                "external_account_id": page_id,
                "account_name": name,
                "handle": f"Page: {name}",
                "avatar_url": avatar,
                "page_access_token": page_token,
                "metadata": {
                    "page_id": page_id,
                    "available_pages": [{"id": p.get("id"), "name": p.get("name")} for p in data]
                }
            }


class FacebookConnector(BasePlatformConnector):
    platform_id = "facebook"
    platform_name = "Facebook"

    @property
    def graph_version(self) -> str:
        return settings.META_GRAPH_API_VERSION

    def get_capabilities(self) -> PlatformCapabilities:
        return PlatformCapabilities(
            video_upload=True,
            image_upload=False,
            carousel_upload=False,
            text_post=True,
            scheduled_publish=True,
            supports_analytics=True,
            oauth_implemented=True,
            implementation_status="partial",
            live_verified=False,
            capability_statuses={
                "oauth": "implemented",
                "text_post": "implemented",
                "video_upload": "implemented",
                "image_upload": "not_implemented",
                "carousel_upload": "not_implemented",
                "analytics": "implemented",
            },
            limitations=[
                "Image and carousel uploads are not implemented yet.",
                "Auto-selects the first managed Facebook Page on OAuth connect; multi-page selector UI is not implemented.",
                "Live publishing is unverified until tested with a real Meta app and Facebook Page."
            ],
            supported_metrics=["views", "impressions", "likes", "comments", "shares"],
            supported_aspect_ratios=["16:9", "1:1", "4:5", "9:16"],
            supported_containers=["mp4", "mov"],
            max_video_size_mb=500,
            max_title_length=100,
            max_description_length=5000
        )

    def validate_metadata(self, metadata: Dict[str, Any]) -> Tuple[bool, Optional[str]]:
        msg = metadata.get("description") or metadata.get("caption") or metadata.get("title", "")
        if len(msg) > 5000:
            return False, f"Facebook message exceeds 5000 characters ({len(msg)} chars)."
        return True, None

    async def reconcile_publication(
        self,
        external_post_id: str,
        access_token: str
    ) -> Optional[Dict[str, Any]]:
        if not external_post_id:
            return None
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(
                f"https://graph.facebook.com/{self.graph_version}/{external_post_id}",
                params={"fields": "id,permalink_url", "access_token": access_token}
            )
            if resp.status_code in (401, 403):
                raise PermissionError("Facebook reconciliation unauthorized.")
            if resp.status_code == 429:
                raise ResourceWarning("Facebook rate limit reached.")
            if resp.status_code == 200 and resp.json().get("id"):
                data = resp.json()
                return {
                    "status": "published",
                    "external_post_id": str(data["id"]),
                    "external_url": data.get("permalink_url") or f"https://www.facebook.com/{data['id']}"
                }
            return None

    async def get_post_metrics(
        self,
        external_post_id: str,
        access_token: str
    ) -> Optional[Dict[str, Any]]:
        """Fetches post reactions/comments from Facebook Graph API."""
        if not external_post_id:
            return None

        url = f"https://graph.facebook.com/{self.graph_version}/{external_post_id}"
        params = {
            "fields": "reactions.summary(total_count),comments.summary(total_count),shares",
            "access_token": access_token
        }

        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(url, params=params)
            if resp.status_code in [401, 403]:
                raise ValueError("REAUTH_REQUIRED")
            if resp.status_code == 429:
                raise ValueError("RATE_LIMITED")
            if resp.status_code != 200:
                logger.warning(f"Facebook analytics fetch failed for {external_post_id}: {resp.status_code}")
                return None

            data = resp.json()
            reactions = data.get("reactions", {}).get("summary", {}).get("total_count")
            comments = data.get("comments", {}).get("summary", {}).get("total_count")
            shares = data.get("shares", {}).get("count")

            return {
                "likes": int(reactions) if reactions is not None else None,
                "comments": int(comments) if comments is not None else None,
                "shares": int(shares) if shares is not None else None,
                "raw": data
            }

    async def publish_text(
        self,
        metadata: Dict[str, Any],
        access_token: str
    ) -> Dict[str, Any]:
        """Publishes a text status to Facebook Page feed."""
        valid, err = self.validate_metadata(metadata)
        if not valid:
            raise ValueError(err)

        message = (metadata.get("description") or metadata.get("caption") or metadata.get("title") or "").strip()
        if not message:
            raise ValueError("Facebook post message cannot be empty.")

        page_id = metadata.get("external_account_id")
        if not page_id:
            raise ValueError("Facebook connection is missing external_account_id (Page ID).")

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"https://graph.facebook.com/{self.graph_version}/{page_id}/feed",
                data={"message": message, "access_token": access_token}
            )
            if resp.status_code not in [200, 201]:
                if resp.status_code in [401, 403]:
                    raise PermissionError(f"Facebook permission error: {resp.text}")
                if resp.status_code == 429:
                    raise ResourceWarning(f"Facebook rate limit reached: {resp.text}")
                raise ValueError(f"Facebook post failed ({resp.status_code}): {resp.text}")

            res_json = resp.json()
            post_id = str(res_json.get("id") or "").strip()
            if not post_id:
                raise ValueError("Facebook API response did not contain a post ID.")

            ext_url = f"https://www.facebook.com/{post_id}"
            return {
                "status": "published",
                "external_post_id": post_id,
                "external_url": ext_url,
                "raw_response": res_json
            }

    async def publish_video(
        self,
        video_path: str,
        metadata: Dict[str, Any],
        access_token: str,
        progress_callback: Optional[Any] = None
    ) -> Dict[str, Any]:
        """Uploads and publishes a video file to a Facebook Page via Graph API."""
        if not os.path.exists(video_path):
            raise FileNotFoundError(f"Video file missing: {video_path}")

        valid, err = self.validate_metadata(metadata)
        if not valid:
            raise ValueError(err)

        title = metadata.get("title", "Reflow Video")
        desc = metadata.get("description") or metadata.get("caption", "")
        page_id = metadata.get("external_account_id")
        if not page_id:
            raise ValueError("Facebook connection is missing external_account_id (Page ID).")

        async with httpx.AsyncClient(timeout=300.0) as client:
            with open(video_path, "rb") as vf:
                resp = await client.post(
                    f"https://graph.facebook.com/{self.graph_version}/{page_id}/videos",
                    data={"title": title, "description": desc, "access_token": access_token},
                    files={"source": (os.path.basename(video_path), vf, "video/mp4")}
                )
            if resp.status_code in [401, 403]:
                raise PermissionError(f"Facebook video upload permission error: {resp.text}")
            if resp.status_code == 429:
                raise ResourceWarning(f"Facebook rate limit reached: {resp.text}")
            if resp.status_code not in [200, 201]:
                raise ValueError(f"Facebook video upload failed ({resp.status_code}): {resp.text}")

            res_json = resp.json()
            video_id = str(res_json.get("id") or "").strip()
            if not video_id:
                raise ValueError("Facebook video upload response missing video ID.")

            ext_url = f"https://www.facebook.com/{page_id}/videos/{video_id}"
            return {
                "status": "published",
                "external_post_id": video_id,
                "external_url": ext_url,
                "raw_response": res_json
            }


facebook_oauth = FacebookOAuthProvider()
facebook_connector = FacebookConnector()
