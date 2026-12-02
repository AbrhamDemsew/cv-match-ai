"""Unit tests for generate-report auth verification."""

from __future__ import annotations

from unittest.mock import MagicMock, patch

import pytest
from appwrite.exception import AppwriteException
from appwrite.models.user import User

from src.auth import CallerIdentity, extract_caller_identity, verify_caller_identity
from src.exceptions import AccessDeniedError


def _make_user(user_id: str) -> User:
    return User.with_data(
        {
            "$id": user_id,
            "$createdAt": "2026-01-01T00:00:00Z",
            "$updatedAt": "2026-01-01T00:00:00Z",
            "name": "Test User",
            "password": "",
            "hash": "",
            "hashOptions": {},
            "registration": "2026-01-01T00:00:00Z",
            "status": True,
            "labels": [],
            "passwordUpdate": "2026-01-01T00:00:00Z",
            "email": "user@example.com",
            "phone": "",
            "emailVerification": True,
            "phoneVerification": False,
            "mfa": False,
            "prefs": {},
            "targets": [],
            "accessedAt": "2026-01-01T00:00:00Z",
        }
    )


def test_extract_caller_identity_missing_headers() -> None:
    with pytest.raises(AccessDeniedError):
        extract_caller_identity({})
    with pytest.raises(AccessDeniedError):
        extract_caller_identity({"x-appwrite-user-id": "u1"})


@patch("src.auth.Account")
def test_verify_caller_identity_valid(mock_account_cls: MagicMock) -> None:
    mock_account = MagicMock()
    mock_account.get.return_value = _make_user("user_123")
    mock_account_cls.return_value = mock_account

    ident = verify_caller_identity(
        {"X-Appwrite-User-Id": "user_123", "X-Appwrite-User-Jwt": "jwt_abc"},
        MagicMock(),
    )
    assert ident == CallerIdentity(user_id="user_123", user_jwt="jwt_abc")


@patch("src.auth.Account")
def test_verify_caller_identity_mismatch_and_invalid_jwt(
    mock_account_cls: MagicMock,
) -> None:
    mock_account = MagicMock()
    mock_account.get.return_value = _make_user("other_user")
    mock_account_cls.return_value = mock_account

    with pytest.raises(AccessDeniedError):
        verify_caller_identity(
            {"x-appwrite-user-id": "user_123", "x-appwrite-user-jwt": "jwt_abc"},
            MagicMock(),
        )

    mock_account.get.side_effect = AppwriteException(
        "Invalid JWT", 401, "general_unauthorized_scope"
    )
    with pytest.raises(AccessDeniedError):
        verify_caller_identity(
            {"x-appwrite-user-id": "user_123", "x-appwrite-user-jwt": "bad"},
            MagicMock(),
        )
