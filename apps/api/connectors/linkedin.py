import os
import urllib.parse
from typing import Dict, Any, List, Optional, Tuple
import httpx

from config import settings
from connectors.base import BasePlatformConnector, BaseOAuthProvider, PlatformCapabilities
from utils.logging import get_logger

logger = get_logger("LinkedInConnector")


class LinkedInOAuthProvider(BaseOAuthProvider):
    platform_id = "linkedin"

    @property
    def client_id(self) -> str:
        return settings.LINKEDIN_CLIENT_ID or ""

    @property
    def client_secret(self) -> str:
        return settings.LINKEDIN_CLIENT_SECRET or ""

    @property
    def redirect_uri(self) -> str:
        return settings.LINKEDIN_REDIRECT_URI

    @property
    def scopes(self) -> List[str]:
        return settings.LINKEDIN_SCOPES

    def is_configured(self) -> bool:
        return bool(self.client_id and self.client_secret)

    def get_authorization_url(self, state: str, code_challenge: Optional[str] = None) -> str:
        params = {
            "response_type": "code",
            "client_id": self.client_id,
            "redirect_uri": self.redirect_uri,
            "scope": " ".join(self.scopes),
            "state": state
        }
        return f"https://www.linkedin.com/oauth/v2/authorization?{urllib.parse.urlencode(params)}"

    async def exchange_code(self, code: str, code_verifier: Optional[str] = None) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                "https://www.linkedin.com/oauth/v2/accessToken",
                data={
                    "grant_type": "authorization_code",
                    "code": code,
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "redirect_uri": self.redirect_uri
                },
                headers={"Content-Type": "application/x-www-form-urlencoded"}
            )
            if resp.status_code != 200:
                raise ValueError(f"LinkedIn code exchange failed ({resp.status_code})")
            data = resp.json()
            if not data.get("access_token"):
                raise ValueError("LinkedIn OAuth response missing access_token.")
            return data

    async def refresh_token(self, refresh_token: str) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                "https://www.linkedin.com/oauth/v2/accessToken",
                data={
                    "grant_type": "refresh_token",
                    "refresh_token": refresh_token,
                    "client_id": self.client_id,
                    "client_secret": self.client_secret
                },
                headers={"Content-Type": "application/x-www-form-urlencoded"}
            )
            if resp.status_code != 200:
                raise ValueError(f"LinkedIn token refresh failed: {resp.status_code}")
            data = resp.json()
            if not data.get("access_token"):
                raise ValueError("LinkedIn token refresh response missing access_token.")
            return data

    async def revoke_token(self, token: str) -> bool:
        return True

    async def fetch_account_info(self, access_token: str) -> Dict[str, Any]:
        """Fetches LinkedIn user profile via OIDC userinfo."""
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(
                "https://api.linkedin.com/v2/userinfo",
                headers={"Authorization": f"Bearer {access_token}"}
            )
            if resp.status_code != 200:
                raise ValueError(f"LinkedIn userinfo request failed ({resp.status_code})")

            data = resp.json()
            sub = data.get("sub", "")
            if not sub:
                raise ValueError("LinkedIn userinfo response missing 'sub' subject ID.")
            name = data.get("name", "LinkedIn Member")
            picture = data.get("picture", "")
            email = data.get("email", "")

            return {
                "external_account_id": f"urn:li:person:{sub}",
                "account_name": name,
                "handle": email or name,
                "avatar_url": picture,
                "metadata": {"sub": sub}
            }


class LinkedInConnector(BasePlatformConnector):
    platform_id = "linkedin"
    platform_name = "LinkedIn"

    def _rest_headers(self, access_token: str) -> Dict[str, str]:
        return {
            "Authorization": f"Bearer {access_token}",
            "Linkedin-Version": settings.LINKEDIN_API_VERSION,
            "X-Restli-Protocol-Version": "2.0.0",
            "Content-Type": "application/json"
        }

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
                "analytics": "partial",
            },
            limitations=[
                "Upgraded to LinkedIn REST Posts/Videos API (/rest/posts, /rest/videos); live publishing is unverified without LinkedIn App Review.",
                "Image and document/carousel uploads are not implemented yet.",
                "Targets personal member URN only; Organization/Company Page selection is not implemented."
            ],
            supported_metrics=["views", "impressions", "clicks", "likes", "comments", "shares"],
            supported_aspect_ratios=["16:9", "1:1", "9:16", "4:5"],
            supported_containers=["mp4", "mov"],
            max_video_size_mb=200,
            max_title_length=100,
            max_description_length=3000
        )

    def validate_metadata(self, metadata: Dict[str, Any]) -> Tuple[bool, Optional[str]]:
        text = metadata.get("description") or metadata.get("caption") or metadata.get("title", "")
        if len(text) > 3000:
            return False, f"LinkedIn post text exceeds 3000 characters ({len(text)} chars)."
        return True, None

    def _extract_post_urn(self, resp: httpx.Response) -> str:
        header_id = resp.headers.get("x-restli-id") or resp.headers.get("X-RestLi-Id")
        if header_id and header_id.strip():
            return header_id.strip()
        try:
            body = resp.json()
            if isinstance(body, dict) and body.get("id"):
                return str(body["id"]).strip()
        except Exception:
            pass
        return ""

    async def get_post_metrics(
        self,
        external_post_id: str,
        access_token: str
    ) -> Optional[Dict[str, Any]]:
        """Fetches social actions / share statistics from LinkedIn API."""
        if not external_post_id:
            return None

        encoded_urn = urllib.parse.quote(external_post_id)
        url = f"https://api.linkedin.com/v2/socialActions/{encoded_urn}"
        headers = {
            "Authorization": f"Bearer {access_token}",
            "X-Restli-Protocol-Version": "2.0.0"
        }

        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(url, headers=headers)
            if resp.status_code in [401, 403]:
                raise ValueError("REAUTH_REQUIRED")
            if resp.status_code == 429:
                raise ValueError("RATE_LIMITED")
            if resp.status_code != 200:
                logger.warning(f"LinkedIn analytics fetch failed for {external_post_id}: {resp.status_code}")
                return None

            data = resp.json()
            likes = data.get("likesSummary", {}).get("totalLikes")
            comments = data.get("commentsSummary", {}).get("totalComments")
            shares = data.get("sharesSummary", {}).get("totalShares")
            views = data.get("viewsSummary", {}).get("totalViews")
            clicks = data.get("clicksSummary", {}).get("totalClicks")

            return {
                "views": int(views) if views is not None else None,
                "impressions": int(views) if views is not None else None,
                "likes": int(likes) if likes is not None else None,
                "comments": int(comments) if comments is not None else None,
                "shares": int(shares) if shares is not None else None,
                "clicks": int(clicks) if clicks is not None else None,
                "raw": data
            }

    async def publish_text(
        self,
        metadata: Dict[str, Any],
        access_token: str
    ) -> Dict[str, Any]:
        """Publishes a text post using the current LinkedIn REST Posts API (/rest/posts)."""
        valid, err = self.validate_metadata(metadata)
        if not valid:
            raise ValueError(err)

        text = (metadata.get("description") or metadata.get("caption") or metadata.get("title") or "").strip()
        if not text:
            raise ValueError("LinkedIn post text cannot be empty.")

        author_urn = metadata.get("external_account_id")
        if not author_urn:
            raise ValueError("LinkedIn connection is missing external_account_id (author URN).")

        body = {
            "author": author_urn,
            "commentary": text,
            "visibility": "PUBLIC",
            "distribution": {
                "feedDistribution": "MAIN_FEED",
                "targetEntities": [],
                "thirdPartyDistributionChannels": []
            },
            "lifecycleState": "PUBLISHED",
            "isReshareDisabledByAuthor": False
        }

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                "https://api.linkedin.com/rest/posts",
                headers=self._rest_headers(access_token),
                json=body
            )
            if resp.status_code not in [200, 201]:
                if resp.status_code in [401, 403]:
                    raise PermissionError(f"LinkedIn authentication error: {resp.text}")
                elif resp.status_code == 429:
                    raise ResourceWarning(f"LinkedIn rate limit reached: {resp.text}")
                raise ValueError(f"LinkedIn text post failed ({resp.status_code}): {resp.text}")

            post_urn = self._extract_post_urn(resp)
            if not post_urn:
                raise ValueError("LinkedIn REST Posts API did not return a post URN (x-restli-id).")

            ext_url = f"https://www.linkedin.com/feed/update/{post_urn}"
            return {
                "status": "published",
                "external_post_id": post_urn,
                "external_url": ext_url,
                "raw_response": resp.json() if resp.content else {"id": post_urn}
            }

    async def publish_video(
        self,
        video_path: str,
        metadata: Dict[str, Any],
        access_token: str,
        progress_callback: Optional[Any] = None
    ) -> Dict[str, Any]:
        """Publishes a video post using LinkedIn REST Videos API + REST Posts API."""
        if not os.path.exists(video_path):
            raise FileNotFoundError(f"Video file missing: {video_path}")

        valid, err = self.validate_metadata(metadata)
        if not valid:
            raise ValueError(err)

        file_size = os.path.getsize(video_path)
        if file_size <= 0:
            raise ValueError("LinkedIn video file is empty.")

        text = (metadata.get("description") or metadata.get("caption") or metadata.get("title") or "").strip()
        author_urn = metadata.get("external_account_id")
        if not author_urn:
            raise ValueError("LinkedIn connection is missing external_account_id (author URN).")

        init_body = {
            "initializeUploadRequest": {
                "owner": author_urn,
                "fileSizeBytes": file_size,
                "uploadCaptions": False,
                "uploadThumbnail": False
            }
        }

        async with httpx.AsyncClient(timeout=120.0) as client:
            reg_resp = await client.post(
                "https://api.linkedin.com/rest/videos?action=initializeUpload",
                headers=self._rest_headers(access_token),
                json=init_body
            )
            if reg_resp.status_code in [401, 403]:
                raise PermissionError(f"LinkedIn video init unauthorized: {reg_resp.text}")
            if reg_resp.status_code == 429:
                raise ResourceWarning(f"LinkedIn rate limit reached: {reg_resp.text}")
            if reg_resp.status_code not in [200, 201]:
                raise ValueError(f"LinkedIn video upload initialization failed ({reg_resp.status_code}): {reg_resp.text}")

            val = reg_resp.json().get("value", {})
            video_urn = val.get("video")
            instructions = val.get("uploadInstructions", [])
            upload_token = val.get("uploadToken", "")

            if not video_urn or not instructions:
                raise ValueError("LinkedIn did not return video URN or uploadInstructions.")

            etags: List[str] = []
            with open(video_path, "rb") as vf:
                for part in instructions:
                    upload_url = part.get("uploadUrl")
                    first_byte = int(part.get("firstByte", 0))
                    last_byte = int(part.get("lastByte", file_size - 1))
                    if not upload_url:
                        raise ValueError("LinkedIn uploadInstruction missing uploadUrl.")
                    vf.seek(first_byte)
                    chunk = vf.read(last_byte - first_byte + 1)
                    up_resp = await client.put(
                        upload_url,
                        headers={"Content-Type": "application/octet-stream"},
                        content=chunk
                    )
                    if up_resp.status_code not in [200, 201]:
                        raise ValueError(f"LinkedIn binary upload failed ({up_resp.status_code})")
                    etag = up_resp.headers.get("ETag") or up_resp.headers.get("etag")
                    if etag:
                        etags.append(etag)

            fin_resp = await client.post(
                "https://api.linkedin.com/rest/videos?action=finalizeUpload",
                headers=self._rest_headers(access_token),
                json={
                    "finalizeUploadRequest": {
                        "video": video_urn,
                        "uploadToken": upload_token,
                        "uploadedPartIds": etags
                    }
                }
            )
            if fin_resp.status_code not in [200, 201]:
                raise ValueError(f"LinkedIn video finalizeUpload failed ({fin_resp.status_code}): {fin_resp.text}")

            post_body = {
                "author": author_urn,
                "commentary": text,
                "visibility": "PUBLIC",
                "distribution": {
                    "feedDistribution": "MAIN_FEED",
                    "targetEntities": [],
                    "thirdPartyDistributionChannels": []
                },
                "content": {
                    "media": {
                        "title": (metadata.get("title") or "Reflow Video")[:100],
                        "id": video_urn
                    }
                },
                "lifecycleState": "PUBLISHED",
                "isReshareDisabledByAuthor": False
            }

            post_resp = await client.post(
                "https://api.linkedin.com/rest/posts",
                headers=self._rest_headers(access_token),
                json=post_body
            )
            if post_resp.status_code in [401, 403]:
                raise PermissionError(f"LinkedIn post creation unauthorized: {post_resp.text}")
            if post_resp.status_code == 429:
                raise ResourceWarning(f"LinkedIn rate limit reached: {post_resp.text}")
            if post_resp.status_code not in [200, 201]:
                raise ValueError(f"LinkedIn video post creation failed ({post_resp.status_code}): {post_resp.text}")

            post_urn = self._extract_post_urn(post_resp)
            if not post_urn:
                raise ValueError("LinkedIn REST Posts API did not return a post URN.")

            ext_url = f"https://www.linkedin.com/feed/update/{post_urn}"
            logger.info(f"Published LinkedIn Video Post: {post_urn} -> {ext_url}")

            return {
                "status": "published",
                "external_post_id": post_urn,
                "external_url": ext_url,
                "raw_response": post_resp.json() if post_resp.content else {"id": post_urn}
            }


linkedin_oauth = LinkedInOAuthProvider()
linkedin_connector = LinkedInConnector()
