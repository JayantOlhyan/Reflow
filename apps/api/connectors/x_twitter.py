import base64
import urllib.parse
from typing import Dict, Any, List, Optional, Tuple
import httpx

from config import settings
from connectors.base import BasePlatformConnector, BaseOAuthProvider, PlatformCapabilities
from utils.logging import get_logger

logger = get_logger("XConnector")


class XOAuthProvider(BaseOAuthProvider):
    platform_id = "x"

    @property
    def client_id(self) -> str:
        return settings.X_CLIENT_ID or ""

    @property
    def client_secret(self) -> str:
        return settings.X_CLIENT_SECRET or ""

    @property
    def redirect_uri(self) -> str:
        return settings.X_REDIRECT_URI

    @property
    def scopes(self) -> List[str]:
        return settings.X_SCOPES

    def is_configured(self) -> bool:
        return bool(self.client_id)

    def get_authorization_url(self, state: str, code_challenge: Optional[str] = None) -> str:
        challenge = code_challenge or state
        method = "S256" if code_challenge else "plain"
        params = {
            "response_type": "code",
            "client_id": self.client_id,
            "redirect_uri": self.redirect_uri,
            "scope": " ".join(self.scopes),
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": method
        }
        return f"https://x.com/i/oauth2/authorize?{urllib.parse.urlencode(params)}"

    def _token_headers(self) -> Dict[str, str]:
        headers = {"Content-Type": "application/x-www-form-urlencoded"}
        if self.client_id and self.client_secret:
            basic = base64.b64encode(f"{self.client_id}:{self.client_secret}".encode("utf-8")).decode("ascii")
            headers["Authorization"] = f"Basic {basic}"
        return headers

    async def exchange_code(self, code: str, code_verifier: Optional[str] = None) -> Dict[str, Any]:
        if not code_verifier:
            raise ValueError("Missing PKCE code_verifier for X OAuth 2.0 token exchange.")
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                "https://api.x.com/2/oauth2/token",
                data={
                    "code": code,
                    "grant_type": "authorization_code",
                    "client_id": self.client_id,
                    "redirect_uri": self.redirect_uri,
                    "code_verifier": code_verifier
                },
                headers=self._token_headers()
            )
            if resp.status_code != 200:
                raise ValueError(f"X code exchange failed ({resp.status_code})")
            data = resp.json()
            if not data.get("access_token"):
                raise ValueError("X OAuth response missing access_token.")
            return data

    async def refresh_token(self, refresh_token: str) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                "https://api.x.com/2/oauth2/token",
                data={
                    "refresh_token": refresh_token,
                    "grant_type": "refresh_token",
                    "client_id": self.client_id
                },
                headers=self._token_headers()
            )
            if resp.status_code != 200:
                raise ValueError(f"X token refresh failed ({resp.status_code})")
            data = resp.json()
            if not data.get("access_token"):
                raise ValueError("X token refresh response missing access_token.")
            return data

    async def revoke_token(self, token: str) -> bool:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    "https://api.x.com/2/oauth2/revoke",
                    data={"token": token, "client_id": self.client_id},
                    headers=self._token_headers()
                )
                return resp.status_code == 200
        except Exception:
            return False

    async def fetch_account_info(self, access_token: str) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(
                "https://api.x.com/2/users/me",
                params={"user.fields": "profile_image_url,username,name"},
                headers={"Authorization": f"Bearer {access_token}"}
            )
            if resp.status_code != 200:
                raise ValueError(f"Failed to fetch X profile ({resp.status_code})")

            data = resp.json().get("data", {})
            user_id = data.get("id", "")
            if not user_id:
                raise ValueError("X user profile response missing user ID.")
            username = data.get("username", "")
            name = data.get("name", "X User")
            avatar = data.get("profile_image_url", "")

            return {
                "external_account_id": user_id,
                "account_name": name,
                "handle": f"@{username}" if username else f"@{name}",
                "avatar_url": avatar,
                "metadata": {"username": username}
            }


class XConnector(BasePlatformConnector):
    platform_id = "x"
    platform_name = "X (Twitter)"

    def get_capabilities(self) -> PlatformCapabilities:
        return PlatformCapabilities(
            video_upload=False,
            image_upload=False,
            carousel_upload=False,
            text_post=True,
            scheduled_publish=False,
            supports_analytics=True,
            oauth_implemented=True,
            implementation_status="partial",
            live_verified=False,
            capability_statuses={
                "oauth": "implemented",
                "text_post": "implemented",
                "video_upload": "not_implemented",
                "image_upload": "not_implemented",
                "carousel_upload": "not_implemented",
                "analytics": "implemented",
            },
            limitations=[
                "Only text posts (tweets <= 280 chars) are implemented.",
                "X v2 chunked media upload (POST /2/media/upload with media.write scope) for video, image, and carousel posts is not implemented yet.",
                "Live publishing is unverified until tested with real X Developer credentials."
            ],
            supported_metrics=["views", "impressions", "likes", "reposts", "replies", "saves"],
            supported_aspect_ratios=["16:9", "1:1", "9:16"],
            supported_containers=["mp4", "mov"],
            max_video_size_mb=100,
            max_title_length=100,
            max_description_length=280,
            max_images_per_carousel=4
        )

    def validate_metadata(self, metadata: Dict[str, Any]) -> Tuple[bool, Optional[str]]:
        text = metadata.get("description") or metadata.get("caption") or metadata.get("title", "")
        if not text or not text.strip():
            return False, "X post text cannot be empty."
        if len(text) > 280:
            return False, f"X post text exceeds 280 characters ({len(text)} chars)."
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
                f"https://api.x.com/2/tweets/{external_post_id}",
                headers={"Authorization": f"Bearer {access_token}"}
            )
            if resp.status_code in (401, 403):
                raise PermissionError("X reconciliation unauthorized.")
            if resp.status_code == 429:
                raise ResourceWarning("X rate limit reached.")
            if resp.status_code == 200 and resp.json().get("data", {}).get("id"):
                return {
                    "status": "published",
                    "external_post_id": external_post_id,
                    "external_url": f"https://x.com/i/status/{external_post_id}"
                }
            return None

    async def get_post_metrics(
        self,
        external_post_id: str,
        access_token: str
    ) -> Optional[Dict[str, Any]]:
        """Fetches public metrics from X API v2 /2/tweets/:id."""
        if not external_post_id:
            return None

        url = f"https://api.x.com/2/tweets/{external_post_id}"
        params = {"tweet.fields": "public_metrics,non_public_metrics"}
        headers = {"Authorization": f"Bearer {access_token}"}

        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(url, params=params, headers=headers)
            if resp.status_code in [401, 403]:
                raise ValueError("REAUTH_REQUIRED")
            if resp.status_code == 429:
                raise ValueError("RATE_LIMITED")
            if resp.status_code != 200:
                logger.warning(f"X analytics fetch failed for {external_post_id}: {resp.status_code}")
                return None

            data = resp.json()
            metrics = data.get("data", {}).get("public_metrics", {})
            impressions = metrics.get("impression_count")
            likes = metrics.get("like_count")
            retweets = metrics.get("retweet_count")
            replies = metrics.get("reply_count")
            bookmarks = metrics.get("bookmark_count")

            return {
                "views": int(impressions) if impressions is not None else None,
                "impressions": int(impressions) if impressions is not None else None,
                "likes": int(likes) if likes is not None else None,
                "reposts": int(retweets) if retweets is not None else None,
                "shares": int(retweets) if retweets is not None else None,
                "replies": int(replies) if replies is not None else None,
                "comments": int(replies) if replies is not None else None,
                "saves": int(bookmarks) if bookmarks is not None else None,
                "raw": metrics
            }

    async def publish_text(
        self,
        metadata: Dict[str, Any],
        access_token: str
    ) -> Dict[str, Any]:
        """Publishes a text-only post using X API v2."""
        valid, err = self.validate_metadata(metadata)
        if not valid:
            raise ValueError(err)

        text = metadata.get("description") or metadata.get("caption") or metadata.get("title", "")
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                "https://api.x.com/2/tweets",
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": "application/json"
                },
                json={"text": text}
            )
            if resp.status_code not in [200, 201]:
                if resp.status_code in [401, 403]:
                    raise PermissionError(f"X authorization error: {resp.text}")
                elif resp.status_code == 429:
                    raise ResourceWarning(f"X rate limit reached: {resp.text}")
                raise ValueError(f"X tweet post failed ({resp.status_code}): {resp.text}")

            res_data = resp.json().get("data", {})
            tweet_id = str(res_data.get("id") or "").strip()
            if not tweet_id:
                raise ValueError("X API response did not contain a valid tweet ID.")

            ext_url = f"https://x.com/i/status/{tweet_id}"
            logger.info(f"Published Tweet: {tweet_id} -> {ext_url}")

            return {
                "status": "published",
                "external_post_id": tweet_id,
                "external_url": ext_url,
                "raw_response": resp.json()
            }


x_oauth = XOAuthProvider()
x_connector = XConnector()
