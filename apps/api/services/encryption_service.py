import base64
import hashlib
from typing import List, Optional
from cryptography.fernet import Fernet, MultiFernet, InvalidToken
from config import settings
from utils.logging import get_logger

logger = get_logger("EncryptionService")


def _derive_fernet(secret: str) -> Fernet:
    if not secret or not secret.strip():
        raise ValueError("ENCRYPTION_SECRET must be a non-empty string.")
    key_bytes = hashlib.sha256(secret.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(key_bytes))


class EncryptionService:
    """
    Provides symmetric token encryption and decryption at rest using Fernet
    (AES-128-CBC + HMAC-SHA256) keyed by the server's ENCRYPTION_SECRET.
    Supports seamless zero-downtime key rotation via ENCRYPTION_SECRET_PREVIOUS.
    """

    def __init__(self, secret: Optional[str] = None, previous_secrets: Optional[str] = None):
        self.reinitialize(secret=secret, previous_secrets=previous_secrets)

    def reinitialize(self, secret: Optional[str] = None, previous_secrets: Optional[str] = None) -> None:
        raw_secret = secret if secret is not None else getattr(settings, "ENCRYPTION_SECRET", "")
        if not raw_secret or not raw_secret.strip():
            raise ValueError("ENCRYPTION_SECRET must be configured before initializing EncryptionService.")

        primary_fernet = _derive_fernet(raw_secret)
        prev_raw = previous_secrets if previous_secrets is not None else getattr(settings, "ENCRYPTION_SECRET_PREVIOUS", None)
        fernets: List[Fernet] = [primary_fernet]

        if prev_raw:
            for item in prev_raw.split(","):
                cleaned = item.strip()
                if cleaned and cleaned != raw_secret:
                    fernets.append(_derive_fernet(cleaned))

        self._primary_fernet = primary_fernet
        self._fernet = MultiFernet(fernets) if len(fernets) > 1 else primary_fernet

    def encrypt_token(self, plain_text: Optional[str]) -> Optional[str]:
        """Encrypts a plaintext token into a secure ciphertext string using the primary key."""
        if not plain_text:
            return None
        try:
            encrypted_bytes = self._primary_fernet.encrypt(plain_text.encode("utf-8"))
            return encrypted_bytes.decode("utf-8")
        except Exception as e:
            logger.error(f"Failed to encrypt token: {e}")
            raise ValueError("Token encryption error")

    def decrypt_token(self, cipher_text: Optional[str]) -> Optional[str]:
        """Decrypts a ciphertext string using the primary key or any configured previous keys."""
        if not cipher_text:
            return None
        try:
            decrypted_bytes = self._fernet.decrypt(cipher_text.encode("utf-8"))
            return decrypted_bytes.decode("utf-8")
        except InvalidToken:
            logger.error("Failed to decrypt token: Invalid token or key mismatch.")
            raise ValueError("Invalid encryption token")
        except Exception as e:
            logger.error(f"Failed to decrypt token: {e}")
            raise ValueError("Token decryption error")

    def needs_rotation(self, cipher_text: Optional[str]) -> bool:
        """Returns True if cipher_text decrypts under a previous key but not the current primary key."""
        if not cipher_text:
            return False
        try:
            self._primary_fernet.decrypt(cipher_text.encode("utf-8"))
            return False
        except InvalidToken:
            # Verify it can be decrypted by MultiFernet (i.e. one of the previous keys)
            self.decrypt_token(cipher_text)
            return True

    def rotate_token(self, cipher_text: Optional[str]) -> Optional[str]:
        """Re-encrypts a ciphertext token under the current primary key."""
        if not cipher_text:
            return None
        plain = self.decrypt_token(cipher_text)
        return self.encrypt_token(plain)


encryption_service = EncryptionService()
