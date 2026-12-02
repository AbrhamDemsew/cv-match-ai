"""
Caller authentication and identity extraction for generate-report Function.

Extracts caller identity from Appwrite execution headers and verifies the
session JWT independently through Appwrite's Account API.
"""

from __future__ import annotations

import logging
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from appwrite.client import Client
from appwrite.exception import AppwriteException
from appwrite.services.account import Account

from src.exceptions import AccessDeniedError

logger = logging.getLogger("generate_report.auth")


@dataclass(frozen=True)
class CallerIdentity:
    """Verified identity of the authenticated user invoking the function."""

    user_id: str
    user_jwt: str


def extract_caller_identity(headers: Mapping[str, Any]) -> CallerIdentity:
    """Extract authenticated caller user ID and JWT from execution headers."""
    normalized = {
        str(k).lower(): str(v).strip() for k, v in headers.items() if v is not None
    }
    user_id = normalized.get("x-appwrite-user-id", "")
    user_jwt = normalized.get("x-appwrite-user-jwt", "")

    if not user_id or not user_jwt:
        raise AccessDeniedError(
            "Authentication required. Missing verified user identity or JWT."
        )

    return CallerIdentity(user_id=user_id, user_jwt=user_jwt)


def _extract_user_id_from_account(account_data: Any) -> str | None:
    if isinstance(account_data, dict):
        uid = account_data.get("$id") or account_data.get("id")
        return str(uid).strip() if uid else None
    if hasattr(account_data, "id") and getattr(account_data, "id", None):
        return str(account_data.id).strip()
    if hasattr(account_data, "$id") and getattr(account_data, "$id", None):
        return str(getattr(account_data, "$id")).strip()
    if hasattr(account_data, "to_dict") and callable(account_data.to_dict):
        d = account_data.to_dict()
        if isinstance(d, dict):
            uid = d.get("$id") or d.get("id")
            return str(uid).strip() if uid else None
    return None


def verify_caller_identity(
    headers: Mapping[str, Any],
    user_client: Client,
) -> CallerIdentity:
    """Extract caller identity and verify session JWT via Account API."""
    identity = extract_caller_identity(headers)

    account_service = Account(user_client)
    try:
        account_data = account_service.get()
    except AppwriteException as exc:
        logger.warning(
            "Session JWT verification failed via Account API (code %s)", exc.code
        )
        raise AccessDeniedError("Invalid or expired session token.") from exc
    except Exception as exc:
        logger.error("Unexpected error during Account API identity verification")
        raise AccessDeniedError(
            "Authentication verification could not be completed."
        ) from exc

    verified_user_id = _extract_user_id_from_account(account_data)
    if not verified_user_id or verified_user_id != identity.user_id:
        logger.warning("Identity mismatch between JWT subject and execution header.")
        raise AccessDeniedError(
            "Authentication identity mismatch. Token does not match user identity."
        )

    return identity
