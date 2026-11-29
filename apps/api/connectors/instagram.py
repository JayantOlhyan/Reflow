import os
import asyncio
import urllib.parse
from typing import Dict, Any, List, Optional, Tuple
import httpx

from config import settings
from connectors.base import BasePlatformConnector, BaseOAuthProvider, PlatformCapabilities
from utils.logging import get_logger

logger = get_logger("InstagramConnector")


class InstagramOAuthProvider(BaseOAuthProvider):
    platform_id = "instagram"

    @property
    def client_id(self) -> str:
        return settings.META_CLIENT_ID or ""

    @property
    def client_secret(self) -> str:
        return settings.META_CLIENT_SECRET or ""

    @property
    def redirect_uri(self) -> str:
        return settings.INSTAGRAM_REDIRECT_URI

    @property
    def scopes(self) -> List[str]:
        return settings.INSTAGRAM_SCOPES

    @property
    def graph_version(self) -> str:
        return settings.META_GRAPH_API_VERSION

    def is_configured(self) -> bool:
        return bool(self.client_id and self.client_secret)

    def get_authorization_url(self, state: str, code_challenge: Optional[str] = None) -> str:
        """Constructs Meta / Instagram Graph API OAuth consent URL."""
        params = {
            "client_id": self.client_id,
            "redirect_uri": self.redirect_uri,
            "response_type": "code",
            "scope": ",".join(self.scopes),
            "state": state
        }
        return f"https://www.facebook.com/{self.graph_version}/dialog/oauth?{urllib.parse.urlencode(params)}"

    async def exchange_code(self, code: str, code_verifier: Optional[str] = None) -> Dict[str, Any]:
        """Exchanges authorization code for short-lived token, then fetches long-lived token."""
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
                logger.error(f"Instagram OAuth code exchange failed: {resp.status_code}")
                raise ValueError(f"OAuth code exchange failed: {resp.status_code}")

            short_data = resp.json()
            short_token = short_data.get("access_token")
            if not short_token:
                raise ValueError("Instagram OAuth response missing access_token.")

            long_resp = await client.get(
                f"https://graph.facebook.com/{self.graph_version}/oauth/access_token",
                params={
                    "grant_type": "fb_exchange_token",
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "fb_exchange_token": short_token
                }
            )
            if long_resp.status_code == 200 and long_resp.json().get("access_token"):
                data = long_resp.json()
                return {
                    "access_token": data.get("access_token"),
                    "expires_in": data.get("expires_in", 5184000),
                    "token_type": "Bearer"
                }
            return short_data

    async def refresh_token(self, refresh_token: str) -> Dict[str, Any]:
        """Refreshes a long-lived access token."""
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
                raise ValueError(f"Instagram token refresh failed: {resp.status_code}")
            data = resp.json()
            if not data.get("access_token"):
                raise ValueError("Instagram token refresh response missing access_token.")
            return data

    async def revoke_token(self, token: str) -> bool:
        """Revokes permissions on Meta Graph API."""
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
        """Retrieves linked Instagram Business Account identity."""
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(
                f"https://graph.facebook.com/{self.graph_version}/me/accounts",
                params={
                    "fields": "name,instagram_business_account{id,username,profile_picture_url}",
                    "access_token": access_token
                }
            )
            if resp.status_code != 200:
                raise ValueError(f"Failed to lookup Instagram account: {resp.status_code}")

            data = resp.json().get("data", [])
            linked = []
            for page in data:
                ig_acc = page.get("instagram_business_account")
                if ig_acc and ig_acc.get("id"):
                    linked.append((page, ig_acc))

            if not linked:
                raise ValueError("No Instagram Professional/Business account linked to this Meta login.")

            page, ig_acc = linked[0]
            return {
                "external_account_id": ig_acc.get("id"),
                "account_name": page.get("name", "Instagram Account"),
                "handle": f"@{ig_acc.get('username')}" if ig_acc.get('username') else "",
                "avatar_url": ig_acc.get("profile_picture_url", ""),
                "metadata": {
                    "page_id": page.get("id"),
                    "available_accounts": [
                        {"id": ig.get("id"), "username": ig.get("username"), "page_name": p.get("name")}
                        for p, ig in linked
                    ]
                }
            }


class InstagramConnector(BasePlatformConnector):
    platform_id = "instagram"
    platform_name = "Instagram"

    @property
    def graph_version(self) -> str:
        return settings.META_GRAPH_API_VERSION

    def _has_public_media_hosting(self) -> bool:
        return bool(settings.PUBLIC_MEDIA_BASE_URL and settings.PUBLIC_MEDIA_BASE_URL.startswith("https://"))

    def get_capabilities(self) -> PlatformCapabilities:
        public_hosting = self._has_public_media_hosting()
        return PlatformCapabilities(
            video_upload=public_hosting,
            image_upload=public_hosting,
            carousel_upload=public_hosting,
            text_post=False,
            scheduled_publish=public_hosting,
            supports_analytics=True,
            oauth_implemented=True,
            implementation_status="partial",
            live_verified=False,
            capability_statuses={
                "oauth": "implemented",
                "video_upload": "partial",
                "image_upload": "partial",
                "carousel_upload": "partial",
                "text_post": "unsupported",
                "analytics": "implemented",
            },
            limitations=[
                "Meta Instagram Graph API requires a publicly reachable HTTPS video_url/image_url (configure PUBLIC_MEDIA_BASE_URL or supply public_media_url); local disk paths cannot be uploaded directly.",
                "Auto-selects first linked Instagram Business account on OAuth connect; account picker is not exposed in UI.",
                "Live publishing is unverified until tested with a real Instagram Business account."
            ],
            supported_metrics=["views", "reach", "impressions", "likes", "comments", "saves", "shares"],
            supported_aspect_ratios=["9:16", "1:1", "4:5"],
            supported_containers=["mp4", "mov"],
            max_video_size_mb=300,
            max_title_length=100,
            max_description_length=2200,
            max_images_per_carousel=10
        )

    def validate_metadata(self, metadata: Dict[str, Any]) -> Tuple[bool, Optional[str]]:
        desc = metadata.get("description") or metadata.get("caption") or ""
        if len(desc) > 2200:
            return False, f"Instagram caption exceeds 2200 characters ({len(desc)} chars)."
        return True, None

    def _resolve_public_media_url(self, local_path: str, metadata: Dict[str, Any], override_key: str = "public_media_url") -> str:
        explicit = metadata.get(override_key)
        if explicit and isinstance(explicit, str) and explicit.startswith("https://"):
            return explicit

        base = (settings.PUBLIC_MEDIA_BASE_URL or "").rstrip("/")
        if base.startswith("https://"):
            storage_root = os.path.abspath(settings.STORAGE_DIR)
            abs_local = os.path.abspath(local_path)
            if abs_local.startswith(storage_root):
                rel = os.path.relpath(abs_local, storage_root).replace(os.sep, "/")
                return f"{base}/storage/{rel}"
            return f"{base}/media/{urllib.parse.quote(os.path.basename(local_path))}"

        raise NotImplementedError(
            "Instagram Graph API requires a publicly accessible HTTPS media URL (configure PUBLIC_MEDIA_BASE_URL); "
            "local filesystem paths cannot be pulled directly by Meta."
        )

    async def _poll_container_until_finished(
        self,
        client: httpx.AsyncClient,
        creation_id: str,
        access_token: str,
        max_polls: int = 30,
        poll_interval_seconds: float = 2.0
    ) -> None:
        for _ in range(max_polls):
            status_resp = await client.get(
                f"https://graph.facebook.com/{self.graph_version}/{creation_id}",
                params={"fields": "status_code,status", "access_token": access_token}
            )
            if status_resp.status_code in (401, 403):
                raise PermissionError(f"Instagram container status check unauthorized: {status_resp.text}")
            if status_resp.status_code == 429:
                raise ResourceWarning("Instagram rate limit reached while polling container.")
            if status_resp.status_code != 200:
                raise ValueError(f"Instagram container status check failed ({status_resp.status_code}): {status_resp.text}")

            payload = status_resp.json()
            status_code = payload.get("status_code")
            if status_code == "FINISHED":
                return
            if status_code in ("ERROR", "EXPIRED"):
                raise ValueError(f"Instagram container processing failed ({status_code}): {payload}")

            await asyncio.sleep(poll_interval_seconds)

        raise TimeoutError(f"Instagram container {creation_id} did not finish processing within {max_polls} polls.")

    async def _fetch_permalink(
        self,
        client: httpx.AsyncClient,
        media_id: str,
        access_token: str
    ) -> Optional[str]:
        resp = await client.get(
            f"https://graph.facebook.com/{self.graph_version}/{media_id}",
            params={"fields": "permalink", "access_token": access_token}
        )
        if resp.status_code == 200:
            permalink = resp.json().get("permalink")
            if isinstance(permalink, str) and permalink.startswith("https://"):
                return permalink
        return None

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
                params={"fields": "id,permalink", "access_token": access_token}
            )
            if resp.status_code in (401, 403):
                raise PermissionError("Instagram reconciliation unauthorized.")
            if resp.status_code == 429:
                raise ResourceWarning("Instagram rate limit reached.")
            if resp.status_code == 200 and resp.json().get("id"):
                data = resp.json()
                return {
                    "status": "published",
                    "external_post_id": str(data["id"]),
                    "external_url": data.get("permalink")
                }
            return None

    async def get_post_metrics(
        self,
        external_post_id: str,
        access_token: str
    ) -> Optional[Dict[str, Any]]:
        """Fetches reach, impressions, likes, comments, saved, shares from Meta Graph API."""
        if not external_post_id:
            return None

        headers = {"Authorization": f"Bearer {access_token}"}
        async with httpx.AsyncClient(timeout=20.0) as client:
            basic_url = f"https://graph.facebook.com/{self.graph_version}/{external_post_id}"
            basic_params = {"fields": "like_count,comments_count,media_type,media_product_type"}
            basic_resp = await client.get(basic_url, params=basic_params, headers=headers)

            if basic_resp.status_code == 401 or (basic_resp.status_code == 400 and "OAuthException" in basic_resp.text):
                raise ValueError("REAUTH_REQUIRED")
            if basic_resp.status_code == 429:
                raise ValueError("RATE_LIMITED")
            if basic_resp.status_code != 200:
                logger.warning(f"Instagram media fetch failed for {external_post_id}: {basic_resp.status_code}")
                return None

            basic_data = basic_resp.json()
            likes = basic_data.get("like_count")
            comments = basic_data.get("comments_count")

            insights_url = f"https://graph.facebook.com/{self.graph_version}/{external_post_id}/insights"
            insights_params = {"metric": "reach,impressions,saved,shares,plays"}
            insights_resp = await client.get(insights_url, params=insights_params, headers=headers)

            reach = impressions = saves = shares = views = None
            if insights_resp.status_code == 200:
                ins_data = insights_resp.json().get("data", [])
                for item in ins_data:
                    name = item.get("name")
                    val = item.get("values", [{}])[0].get("value")
                    if name == "reach":
                        reach = int(val) if val is not None else None
                    elif name == "impressions":
                        impressions = int(val) if val is not None else None
                    elif name == "saved":
                        saves = int(val) if val is not None else None
                    elif name == "shares":
                        shares = int(val) if val is not None else None
                    elif name == "plays":
                        views = int(val) if val is not None else None

            return {
                "views": views or impressions,
                "impressions": impressions,
                "reach": reach,
                "likes": int(likes) if likes is not None else None,
                "comments": int(comments) if comments is not None else None,
                "saves": saves,
                "shares": shares,
                "raw": basic_data
            }

    async def publish_video(
        self,
        video_path: str,
        metadata: Dict[str, Any],
        access_token: str,
        progress_callback: Optional[Any] = None
    ) -> Dict[str, Any]:
        """Publishes a 9:16 Reel to Instagram using the Graph API container workflow."""
        if not os.path.exists(video_path):
            raise FileNotFoundError(f"Video file missing: {video_path}")

        valid, err = self.validate_metadata(metadata)
        if not valid:
            raise ValueError(err)

        ig_user_id = metadata.get("external_account_id")
        if not ig_user_id:
            raise ValueError("Instagram connection is missing external_account_id (IG Business User ID).")

        public_video_url = self._resolve_public_media_url(video_path, metadata)

        caption = metadata.get("description") or metadata.get("caption") or metadata.get("title", "")
        tags = metadata.get("tags", [])
        if tags and "#" not in caption:
            tag_str = " ".join([f"#{t.lstrip('#')}" for t in tags])
            caption = f"{caption}\n\n{tag_str}".strip()

        async with httpx.AsyncClient(timeout=120.0) as client:
            container_resp = await client.post(
                f"https://graph.facebook.com/{self.graph_version}/{ig_user_id}/media",
                data={
                    "media_type": "REELS",
                    "video_url": public_video_url,
                    "caption": caption,
                    "access_token": access_token
                }
            )
            if container_resp.status_code not in [200, 201]:
                if container_resp.status_code in [401, 403]:
                    raise PermissionError(f"Instagram authorization error: {container_resp.text}")
                if container_resp.status_code == 429:
                    raise ResourceWarning(f"Instagram rate limit reached: {container_resp.text}")
                raise ValueError(f"Failed to create Instagram container ({container_resp.status_code}): {container_resp.text}")

            creation_id = container_resp.json().get("id")
            if not creation_id:
                raise ValueError("Instagram API did not return container creation ID.")

            await self._poll_container_until_finished(client, creation_id, access_token)

            publish_resp = await client.post(
                f"https://graph.facebook.com/{self.graph_version}/{ig_user_id}/media_publish",
                data={"creation_id": creation_id, "access_token": access_token}
            )
            if publish_resp.status_code in [401, 403]:
                raise PermissionError(f"Instagram publish authorization error: {publish_resp.text}")
            if publish_resp.status_code == 429:
                raise ResourceWarning(f"Instagram rate limit reached: {publish_resp.text}")
            if publish_resp.status_code not in [200, 201]:
                raise ValueError(f"Instagram media publish failed ({publish_resp.status_code}): {publish_resp.text}")

            media_id = str(publish_resp.json().get("id") or "").strip()
            if not media_id:
                raise ValueError("Instagram media_publish response did not include a media ID.")

            external_url = await self._fetch_permalink(client, media_id, access_token)
            logger.info(f"Published Instagram Reel: {media_id} -> {external_url or 'permalink unavailable'}")

            return {
                "status": "published",
                "external_post_id": media_id,
                "external_url": external_url,
                "raw_response": publish_resp.json()
            }

    async def publish_image(
        self,
        image_path: str,
        metadata: Dict[str, Any],
        access_token: str
    ) -> Dict[str, Any]:
        """Publishes a single photo post to Instagram."""
        if not os.path.exists(image_path):
            raise FileNotFoundError(f"Image file missing: {image_path}")

        ig_user_id = metadata.get("external_account_id")
        if not ig_user_id:
            raise ValueError("Instagram connection is missing external_account_id (IG Business User ID).")

        public_image_url = self._resolve_public_media_url(image_path, metadata)
        caption = metadata.get("description") or metadata.get("caption", "")

        async with httpx.AsyncClient(timeout=60.0) as client:
            container_resp = await client.post(
                f"https://graph.facebook.com/{self.graph_version}/{ig_user_id}/media",
                data={"image_url": public_image_url, "caption": caption, "access_token": access_token}
            )
            if container_resp.status_code in [401, 403]:
                raise PermissionError(f"Instagram authorization error: {container_resp.text}")
            if container_resp.status_code == 429:
                raise ResourceWarning(f"Instagram rate limit reached: {container_resp.text}")
            if container_resp.status_code not in [200, 201]:
                raise ValueError(f"Failed to create Instagram photo container: {container_resp.text}")

            creation_id = container_resp.json().get("id")
            if not creation_id:
                raise ValueError("Instagram photo container response missing ID.")

            await self._poll_container_until_finished(client, creation_id, access_token)

            publish_resp = await client.post(
                f"https://graph.facebook.com/{self.graph_version}/{ig_user_id}/media_publish",
                data={"creation_id": creation_id, "access_token": access_token}
            )
            if publish_resp.status_code not in [200, 201]:
                raise ValueError(f"Instagram photo publish failed ({publish_resp.status_code}): {publish_resp.text}")

            media_id = str(publish_resp.json().get("id") or "").strip()
            if not media_id:
                raise ValueError("Instagram photo publish response missing media ID.")

            external_url = await self._fetch_permalink(client, media_id, access_token)
            return {
                "status": "published",
                "external_post_id": media_id,
                "external_url": external_url,
                "raw_response": publish_resp.json()
            }

    async def publish_carousel(
        self,
        image_paths: List[str],
        metadata: Dict[str, Any],
        access_token: str
    ) -> Dict[str, Any]:
        """Publishes a multi-image carousel to Instagram."""
        if not image_paths:
            raise ValueError("No slide images provided for Instagram carousel.")

        ig_user_id = metadata.get("external_account_id")
        if not ig_user_id:
            raise ValueError("Instagram connection is missing external_account_id (IG Business User ID).")

        caption = metadata.get("description") or metadata.get("caption", "")
        children_ids: List[str] = []

        async with httpx.AsyncClient(timeout=120.0) as client:
            explicit_urls = metadata.get("public_carousel_urls") or []
            for idx, img_path in enumerate(image_paths[:10]):
                if not os.path.exists(img_path):
                    raise FileNotFoundError(f"Carousel slide missing: {img_path}")
                if idx < len(explicit_urls) and str(explicit_urls[idx]).startswith("https://"):
                    img_url = explicit_urls[idx]
                else:
                    img_url = self._resolve_public_media_url(img_path, metadata)

                sub_resp = await client.post(
                    f"https://graph.facebook.com/{self.graph_version}/{ig_user_id}/media",
                    data={"image_url": img_url, "is_carousel_item": "true", "access_token": access_token}
                )
                if sub_resp.status_code in [401, 403]:
                    raise PermissionError(f"Instagram carousel item authorization error: {sub_resp.text}")
                if sub_resp.status_code == 429:
                    raise ResourceWarning(f"Instagram rate limit reached: {sub_resp.text}")
                if sub_resp.status_code not in [200, 201]:
                    raise ValueError(f"Failed to create carousel slide {idx + 1} container: {sub_resp.text}")

                child_id = sub_resp.json().get("id")
                if not child_id:
                    raise ValueError(f"Carousel slide {idx + 1} container response missing ID.")
                children_ids.append(child_id)

            parent_resp = await client.post(
                f"https://graph.facebook.com/{self.graph_version}/{ig_user_id}/media",
                data={
                    "media_type": "CAROUSEL",
                    "caption": caption,
                    "children": ",".join(children_ids),
                    "access_token": access_token
                }
            )
            if parent_resp.status_code not in [200, 201]:
                raise ValueError(f"Failed to create Instagram carousel container: {parent_resp.text}")

            parent_id = parent_resp.json().get("id")
            if not parent_id:
                raise ValueError("Instagram carousel container response missing ID.")

            await self._poll_container_until_finished(client, parent_id, access_token)

            pub_resp = await client.post(
                f"https://graph.facebook.com/{self.graph_version}/{ig_user_id}/media_publish",
                data={"creation_id": parent_id, "access_token": access_token}
            )
            if pub_resp.status_code not in [200, 201]:
                raise ValueError(f"Instagram carousel publish failed ({pub_resp.status_code}): {pub_resp.text}")

            media_id = str(pub_resp.json().get("id") or "").strip()
            if not media_id:
                raise ValueError("Instagram carousel publish response missing media ID.")

            external_url = await self._fetch_permalink(client, media_id, access_token)
            return {
                "status": "published",
                "external_post_id": media_id,
                "external_url": external_url,
                "raw_response": pub_resp.json()
            }


instagram_oauth = InstagramOAuthProvider()
instagram_connector = InstagramConnector()
