#!/usr/bin/env python3
"""
Safe OAuth credential key rotation & migration script for Reflow.

Usage:
    OLD_ENCRYPTION_SECRET=... NEW_ENCRYPTION_SECRET=... python scripts/rotate_encryption_key.py [--dry-run]

Reads encrypted OAuth tokens from PlatformConnection records, decrypts them with
OLD_ENCRYPTION_SECRET, re-encrypts with NEW_ENCRYPTION_SECRET, verifies round-trip
decryption before committing, and preserves all connection metadata.
Never prints plaintext tokens or encryption secrets.
"""
import argparse
import asyncio
import os
import sys

API_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "apps", "api"))
if API_DIR not in sys.path:
    sys.path.insert(0, API_DIR)

from sqlalchemy import select
from database import async_session_factory, init_db
from models.entities import PlatformConnection
from services.encryption_service import EncryptionService


async def rotate_credentials(old_secret: str, new_secret: str, dry_run: bool = False) -> dict:
    if not old_secret or len(old_secret.strip()) < 32:
        raise ValueError("OLD_ENCRYPTION_SECRET must be set and at least 32 characters long.")
    if not new_secret or len(new_secret.strip()) < 32:
        raise ValueError("NEW_ENCRYPTION_SECRET must be set and at least 32 characters long.")
    if old_secret == new_secret:
        raise ValueError("NEW_ENCRYPTION_SECRET must differ from OLD_ENCRYPTION_SECRET.")

    old_svc = EncryptionService(secret=old_secret, previous_secrets="")
    new_svc = EncryptionService(secret=new_secret, previous_secrets="")

    await init_db()

    stats = {"scanned": 0, "migrated": 0, "already_new": 0, "skipped_empty": 0, "failed": 0}

    async with async_session_factory() as session:
        res = await session.execute(select(PlatformConnection))
        connections = res.scalars().all()

        for conn in connections:
            stats["scanned"] += 1
            if not conn.access_token_encrypted and not conn.refresh_token_encrypted:
                stats["skipped_empty"] += 1
                continue

            try:
                updated = False
                for field_name in ("access_token_encrypted", "refresh_token_encrypted"):
                    cipher = getattr(conn, field_name)
                    if not cipher:
                        continue

                    # Check if already decryptable with new key
                    try:
                        new_svc.decrypt_token(cipher)
                        continue
                    except ValueError:
                        pass

                    plain = old_svc.decrypt_token(cipher)
                    reencrypted = new_svc.encrypt_token(plain)
                    # Verify round-trip before persisting
                    if new_svc.decrypt_token(reencrypted) != plain:
                        raise ValueError(f"Round-trip verification failed for {conn.id}.{field_name}")

                    if not dry_run:
                        setattr(conn, field_name, reencrypted)
                    updated = True

                if updated:
                    stats["migrated"] += 1
                else:
                    stats["already_new"] += 1
            except Exception as exc:
                stats["failed"] += 1
                print(f"[ERROR] Failed rotating connection {conn.id} ({conn.platform}): {type(exc).__name__}")

        if stats["failed"] > 0:
            await session.rollback()
            raise RuntimeError(f"Aborting key rotation due to {stats['failed']} failure(s); transaction rolled back.")

        if dry_run:
            await session.rollback()
        else:
            await session.commit()

    return stats


def main() -> int:
    parser = argparse.ArgumentParser(description="Safely rotate ENCRYPTION_SECRET for stored PlatformConnection credentials.")
    parser.add_argument("--dry-run", action="store_true", help="Verify decryption and re-encryption without committing.")
    args = parser.parse_args()

    old_secret = os.environ.get("OLD_ENCRYPTION_SECRET", "")
    new_secret = os.environ.get("NEW_ENCRYPTION_SECRET", "")

    stats = asyncio.run(rotate_credentials(old_secret, new_secret, dry_run=args.dry_run))
    mode = "DRY-RUN" if args.dry_run else "COMMITTED"
    print(
        f"[{mode}] scanned={stats['scanned']} migrated={stats['migrated']} "
        f"already_new={stats['already_new']} skipped_empty={stats['skipped_empty']} failed={stats['failed']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
