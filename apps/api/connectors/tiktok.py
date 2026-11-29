import os
import asyncio
import urllib.parse
from typing import Dict, Any, List, Optional, Tuple
import httpx

from config import settings
from connectors.base import BasePlatformConnector, BaseOAuthProvider, PlatformCapabilities
from utils.logging import get_logger

logger = get_logger("TikTokConnector")


class TikTokOAuthProvider(BaseOAuthProvider):
    platform_id = "tiktok"

    @property
    def client_key(self) -> str:
        return settings.TIKTOK_CLIENT_KEY or ""

    @property
    def client_secret(self) -> str:
        return settings.TIKTOK_CLIENT_SECRET or ""

    @property
    def redirect_uri(self) -> str:
        return settings.TIKTOK_REDIRECT_URI

    @property
    def scopes(self) -> List[str]:
        return settings.TIKTOK_SCOPES

    def is_configured(self) -> bool:
        return bool(self.client_key and self.client_secret)

    def get_authorization_url(self, state: str, code_challenge: Optional[str] = None) -> str:
        params = {
            "client_key": self.client_key,
            "response_type": "code",
            "scope": ",".join(self.scopes),
            "redirect_uri": self.redirect_uri,
            "state": state
        }
        return f"https://www.tiktok.com/v2/auth/authorize/?{urllib.parse.urlencode(params)}"

    def _extract_token_payload(self, payload: Dict[str, Any], op_name: str) -> Dict[str, Any]:
        # TikTok v2 token responses return fields at top-level (some wrappers nest under data)
        if payload.get("error"):
            raise ValueError(f"TikTok {op_name} error: {payload.get('error_description') or payload.get('error')}")
        src = payload.get("data") if isinstance(payload.get("data"), dict) and payload["data"].get("access_token") else payload
        access_token = src.get("access_token")
        if not access_token:
            raise ValueError(f"TikTok {op_name} response missing access_token.")
        return {
            "access_token": access_token,
            "refresh_token": src.get("refresh_token"),
            "expires_in": src.get("expires_in", 86400),
            "open_id": src.get("open_id")
        }

    async def exchange_code(self, code: str, code_verifier: Optional[str] = None) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                "https://open.tiktokapis.com/v2/oauth/token/",
                data={
                    "client_key": self.client_key,
                    "client_secret": self.client_secret,
                    "code": code,
                    "grant_type": "authorization_code",
                    "redirect_uri": self.redirect_uri
                },
                headers={"Content-Type": "application/x-www-form-urlencoded"}
            )
            if resp.status_code != 200:
                raise ValueError(f"TikTok OAuth code exchange failed ({resp.status_code})")
            return self._extract_token_payload(resp.json(), "code exchange")

    async def refresh_token(self, refresh_token: str) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                "https://open.tiktokapis.com/v2/oauth/token/",
                data={
                    "client_key": self.client_key,
                    "client_secret": self.client_secret,
                    "grant_type": "refresh_token",
                    "refresh_token": refresh_token
                },
                headers={"Content-Type": "application/x-www-form-urlencoded"}
            )
            if resp.status_code != 200:
                raise ValueError(f"TikTok token refresh failed ({resp.status_code})")
            return self._extract_token_payload(resp.json(), "token refresh")

    async def revoke_token(self, token: str) -> bool:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    "https://open.tiktokapis.com/v2/oauth/revoke/",
                    data={"client_key": self.client_key, "client_secret": self.client_secret, "token": token},
                    headers={"Content-Type": "application/x-www-form-urlencoded"}
                )
                return resp.status_code == 200
        except Exception:
            return False

    async def fetch_account_info(self, access_token: str) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(
                "https://open.tiktokapis.com/v2/user/info/",
                params={"fields": "open_id,union_id,avatar_url,display_name,username"},
                headers={"Authorization": f"Bearer {access_token}"}
            )
            if resp.status_code != 200:
                raise ValueError(f"TikTok user info failed ({resp.status_code})")
            user = resp.json().get("data", {}).get("user", {})
            open_id = user.get("open_id", "")
            if not open_id:
                raise ValueError("TikTok user info response missing open_id.")
            username = user.get("username") or user.get("display_name") or "creator"
            return {
                "external_account_id": open_id,
                "account_name": user.get("display_name", "TikTok Creator"),
                "handle": f"@{username}",
                "avatar_url": user.get("avatar_url", ""),
                "metadata": {"username": username, "union_id": user.get("union_id")}
            }


class TikTokConnector(BasePlatformConnector):
    platform_id = "tiktok"
    platform_name = "TikTok"

    def get_capabilities(self) -> PlatformCapabilities:
        return PlatformCapabilities(
            video_upload=True,
            image_upload=False,
            carousel_upload=False,
            text_post=False,
            scheduled_publish=False,
            supports_analytics=False,
            oauth_implemented=True,
            implementation_status="partial",
            live_verified=False,
            capability_statuses={
                "oauth": "implemented",
                "video_upload": "implemented",
                "image_upload": "unsupported",
                "carousel_upload": "unsupported",
                "text_post": "unsupported",
                "analytics": "unsupported",
            },
            limitations=[
                "TikTok Direct Post (video.publish) requires TikTok Content Posting API app audit approval; unaudited apps are restricted to SELF_ONLY or inbox upload.",
                "Live publishing is unverified until tested with an approved TikTok Developer app."
            ],
            supported_aspect_ratios=["9:16"],
            supported_containers=["mp4"],
            max_video_size_mb=500,
            max_title_length=150,
            max_description_length=2200
        )

    def validate_metadata(self, metadata: Dict[str, Any]) -> Tuple[bool, Optional[str]]:
        title = metadata.get("title") or metadata.get("description") or ""
        if len(title) > 2200:
            return False, f"TikTok caption exceeds 2200 characters ({len(title)} chars)."
        return True, None

    async def reconcile_publication(
        self,
        external_post_id: str,
        access_token: str
    ) -> Optional[Dict[str, Any]]:
        if not external_post_id:
            return None
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                "https://open.tiktokapis.com/v2/post/publish/status/fetch/",
                headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json; charset=UTF-8"},
                json={"publish_id": external_post_id}
            )
            if resp.status_code in (401, 403):
                raise PermissionError("TikTok status reconciliation unauthorized.")
            if resp.status_code == 429:
                raise ResourceWarning("TikTok rate limit reached.")
            if resp.status_code != 200:
                return None
            data = resp.json().get("data", {})
            pub_status = data.get("status")
            if pub_status == "PUBLISH_COMPLETE":
                public_ids = data.get("publicaly_available_post_id") or []
                real_id = str(public_ids[0]) if public_ids else external_post_id
                return {
                    "status": "published",
                    "external_post_id": real_id,
                    "external_url": None
                }
            if pub_status == "FAILED":
                return {"status": "failed", "reason": data.get("fail_reason") or "TikTok publish failed."}
            return {"status": "processing", "external_post_id": external_post_id, "external_url": None}

    async def publish_video(
        self,
        video_path: str,
        metadata: Dict[str, Any],
        access_token: str,
        progress_callback: Optional[Any] = None
    ) -> Dict[str, Any]:
        if not os.path.exists(video_path):
            raise FileNotFoundError(f"Video file missing: {video_path}")

        valid, err = self.validate_metadata(metadata)
        if not valid:
            raise ValueError(err)

        file_size = os.path.getsize(video_path)
        if file_size <= 0:
            raise ValueError("TikTok video file is empty.")

        title = metadata.get("description") or metadata.get("caption") or metadata.get("title") or "Reflow Short Video"
        privacy = str(metadata.get("privacy", "PRIVATE")).upper()
        privacy_level = "PUBLIC_TO_EVERYONE" if privacy == "PUBLIC" else "SELF_ONLY"

        init_body = {
            "post_info": {
                "title": title[:2200],
                "privacy_level": privacy_level,
                "disable_duet": False,
                "disable_comment": False,
                "disable_stitch": False
            },
            "source_info": {
                "source": "FILE_UPLOAD",
                "video_size": file_size,
                "chunk_size": file_size,
                "total_chunk_count": 1
            }
        }

        async with httpx.AsyncClient(timeout=300.0) as client:
            # Step 1: Initialize upload
            init_resp = await client.post(
                "https://open.tiktokapis.com/v2/post/publish/video/init/",
                headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json; charset=UTF-8"},
                json=init_body
            )
            if init_resp.status_code in (401, 403):
                raise PermissionError(f"TikTok authorization error: {init_resp.text}")
            if init_resp.status_code == 429:
                raise ResourceWarning(f"TikTok rate limit reached: {init_resp.text}")
            if init_resp.status_code not in [200, 201]:
                raise ValueError(f"TikTok publish initialization failed ({init_resp.status_code}): {init_resp.text}")

            init_json = init_resp.json()
            err_obj = init_json.get("error", {})
            if err_obj.get("code") and err_obj.get("code") != "ok":
                raise ValueError(f"TikTok API error ({err_obj.get('code')}): {err_obj.get('message')}")

            data = init_json.get("data", {})
            publish_id = str(data.get("publish_id") or "").strip()
            upload_url = data.get("upload_url")
            if not publish_id or not upload_url:
                raise ValueError("TikTok init response missing publish_id or upload_url.")

            # Step 2: PUT video binary
            with open(video_path, "rb") as vf:
                up_resp = await client.put(
                    upload_url,
                    headers={
                        "Content-Type": "video/mp4",
                        "Content-Range": f"bytes 0-{file_size - 1}/{file_size}",
                        "Content-Length": str(file_size)
                    },
                    content=vf.read()
                )
            if up_resp.status_code not in (200, 201, 206):
                raise ValueError(f"TikTok video binary upload failed ({up_resp.status_code}): {up_resp.text}")

            # Step 3: Poll publish status until terminal confirmation
            for _ in range(30):
                status_resp = await client.post(
                    "https://open.tiktokapis.com/v2/post/publish/status/fetch/",
                    headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json; charset=UTF-8"},
                    json={"publish_id": publish_id}
                )
                if status_resp.status_code in (401, 403):
                    raise PermissionError("TikTok status poll unauthorized.")
                if status_resp.status_code == 429:
                    raise ResourceWarning("TikTok rate limit reached during status poll.")
                if status_resp.status_code != 200:
                    raise ValueError(f"TikTok status fetch failed ({status_resp.status_code})")

                st_data = status_resp.json().get("data", {})
                pub_status = st_data.get("status")
                if pub_status == "PUBLISH_COMPLETE":
                    public_ids = st_data.get("publicaly_available_post_id") or []
                    confirmed_id = str(public_ids[0]) if public_ids else publish_id
                    return {
                        "status": "published",
                        "external_post_id": confirmed_id,
                        "external_url": None,
                        "raw_response": status_resp.json()
                    }
                if pub_status == "FAILED":
                    raise ValueError(f"TikTok publishing failed: {st_data.get('fail_reason') or 'unknown error'}")

                await asyncio.sleep(2)

            return {
                "status": "processing",
                "external_post_id": publish_id,
                "external_url": None,
                "raw_response": {"publish_id": publish_id, "status": "PROCESSING_UPLOAD"}
            }


tiktok_oauth = TikTokOAuthProvider()
tiktok_connector = TikTokConnector()
