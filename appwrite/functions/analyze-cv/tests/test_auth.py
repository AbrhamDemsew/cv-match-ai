"""Unit tests for auth module."""

from unittest.mock import MagicMock, patch

import pytest
from appwrite.exception import AppwriteException
from appwrite.models.user import User
from src.auth import (
    CallerIdentity,
    _extract_user_id_from_account,
    extract_caller_identity,
    verify_caller_identity,
)
from src.exceptions import AccessDeniedError


def _make_sdk_user(
    user_id: str = "user_abc123", email: str = "user@example.com"
) -> User:
    """Helper to instantiate an authentic Appwrite SDK User model instance."""
    return User.with_data(
        {
            "$id": user_id,
            "$createdAt": "2026-01-01T00:00:00.000+00:00",
            "$updatedAt": "2026-01-01T00:00:00.000+00:00",
            "name": "Test User",
            "password": "",
            "hash": "",
            "hashOptions": {},
            "registration": "2026-01-01T00:00:00.000+00:00",
            "status": True,
            "labels": [],
            "passwordUpdate": "",
            "email": email,
            "phone": "",
            "emailVerification": True,
            "phoneVerification": False,
            "mfa": False,
            "prefs": {},
            "targets": [],
            "accessedAt": "2026-01-01T00:00:00.000+00:00",
        }
    )


def test_extract_caller_identity_valid() -> None:
    headers = {
        "x-appwrite-user-id": "user_abc123",
        "x-appwrite-user-jwt": "jwt_token_sample",
    }
    identity = extract_caller_identity(headers)
    assert isinstance(identity, CallerIdentity)
    assert identity.user_id == "user_abc123"
    assert identity.user_jwt == "jwt_token_sample"


def test_extract_caller_identity_case_insensitive() -> None:
    headers = {
        "X-Appwrite-User-Id": "user_abc123",
        "X-Appwrite-User-Jwt": "jwt_token_sample",
    }
    identity = extract_caller_identity(headers)
    assert identity.user_id == "user_abc123"
    assert identity.user_jwt == "jwt_token_sample"


def test_extract_caller_identity_missing_user_id() -> None:
    headers = {
        "x-appwrite-user-jwt": "jwt_token_sample",
    }
    with pytest.raises(AccessDeniedError):
        extract_caller_identity(headers)


def test_extract_caller_identity_missing_jwt() -> None:
    headers = {
        "x-appwrite-user-id": "user_abc123",
    }
    with pytest.raises(AccessDeniedError):
        extract_caller_identity(headers)


def test_extract_caller_identity_empty_values() -> None:
    headers = {
        "x-appwrite-user-id": "   ",
        "x-appwrite-user-jwt": "",
    }
    with pytest.raises(AccessDeniedError):
        extract_caller_identity(headers)


def test_extract_caller_identity_none_values() -> None:
    headers = {
        "x-appwrite-user-id": None,
        "x-appwrite-user-jwt": None,
    }
    with pytest.raises(AccessDeniedError):
        extract_caller_identity(headers)


def test_extract_user_id_from_account_helper() -> None:
    # 1. SDK User model
    sdk_user = _make_sdk_user("user_sdk_1")
    assert _extract_user_id_from_account(sdk_user) == "user_sdk_1"

    # 2. Dict with $id
    assert _extract_user_id_from_account({"$id": "user_dict_1"}) == "user_dict_1"

    # 3. Dict with id
    assert _extract_user_id_from_account({"id": "user_dict_2"}) == "user_dict_2"

    # 4. Dict with both ($id takes precedence)
    assert (
        _extract_user_id_from_account({"$id": "primary", "id": "secondary"})
        == "primary"
    )

    # 5. Missing or empty
    assert _extract_user_id_from_account({}) is None
    assert _extract_user_id_from_account(None) is None
    assert _extract_user_id_from_account({"email": "test@example.com"}) is None


@patch("src.auth.Account")
def test_verify_caller_identity_with_sdk_user_model(
    mock_account_cls: MagicMock,
) -> None:
    mock_account = MagicMock()
    mock_account.get.return_value = _make_sdk_user("user_abc123")
    mock_account_cls.return_value = mock_account

    headers = {
        "x-appwrite-user-id": "user_abc123",
        "x-appwrite-user-jwt": "valid_token",
    }
    mock_client = MagicMock()
    identity = verify_caller_identity(headers, mock_client)

    assert identity.user_id == "user_abc123"
    assert identity.user_jwt == "valid_token"
    mock_account.get.assert_called_once()


@patch("src.auth.Account")
def test_verify_caller_identity_with_dict_dollar_id(
    mock_account_cls: MagicMock,
) -> None:
    mock_account = MagicMock()
    mock_account.get.return_value = {"$id": "user_abc123", "email": "user@example.com"}
    mock_account_cls.return_value = mock_account

    headers = {
        "x-appwrite-user-id": "user_abc123",
        "x-appwrite-user-jwt": "valid_token",
    }
    mock_client = MagicMock()
    identity = verify_caller_identity(headers, mock_client)

    assert identity.user_id == "user_abc123"
    assert identity.user_jwt == "valid_token"
    mock_account.get.assert_called_once()


@patch("src.auth.Account")
def test_verify_caller_identity_with_dict_id(mock_account_cls: MagicMock) -> None:
    mock_account = MagicMock()
    mock_account.get.return_value = {"id": "user_abc123", "email": "user@example.com"}
    mock_account_cls.return_value = mock_account

    headers = {
        "x-appwrite-user-id": "user_abc123",
        "x-appwrite-user-jwt": "valid_token",
    }
    mock_client = MagicMock()
    identity = verify_caller_identity(headers, mock_client)

    assert identity.user_id == "user_abc123"
    assert identity.user_jwt == "valid_token"
    mock_account.get.assert_called_once()


@patch("src.auth.Account")
def test_verify_caller_identity_missing_id_in_response(
    mock_account_cls: MagicMock,
) -> None:
    mock_account = MagicMock()
    mock_account.get.return_value = {"email": "user@example.com"}
    mock_account_cls.return_value = mock_account

    headers = {
        "x-appwrite-user-id": "user_abc123",
        "x-appwrite-user-jwt": "valid_token",
    }
    mock_client = MagicMock()
    with pytest.raises(AccessDeniedError) as exc_info:
        verify_caller_identity(headers, mock_client)
    assert "identity mismatch" in str(exc_info.value).lower()


@patch("src.auth.Account")
def test_verify_caller_identity_mismatched_user_id_dict(
    mock_account_cls: MagicMock,
) -> None:
    mock_account = MagicMock()
    # Token belongs to attacker_user, but header claims victim_user
    mock_account.get.return_value = {
        "$id": "attacker_user",
        "email": "attacker@example.com",
    }
    mock_account_cls.return_value = mock_account

    headers = {
        "x-appwrite-user-id": "victim_user",
        "x-appwrite-user-jwt": "attacker_token",
    }
    mock_client = MagicMock()
    with pytest.raises(AccessDeniedError) as exc_info:
        verify_caller_identity(headers, mock_client)
    assert "identity mismatch" in str(exc_info.value).lower()


@patch("src.auth.Account")
def test_verify_caller_identity_mismatched_user_id_sdk_model(
    mock_account_cls: MagicMock,
) -> None:
    mock_account = MagicMock()
    # SDK model with attacker_user ID
    mock_account.get.return_value = _make_sdk_user("attacker_user")
    mock_account_cls.return_value = mock_account

    headers = {
        "x-appwrite-user-id": "victim_user",
        "x-appwrite-user-jwt": "attacker_token",
    }
    mock_client = MagicMock()
    with pytest.raises(AccessDeniedError) as exc_info:
        verify_caller_identity(headers, mock_client)
    assert "identity mismatch" in str(exc_info.value).lower()


@patch("src.auth.Account")
def test_verify_caller_identity_invalid_jwt(mock_account_cls: MagicMock) -> None:
    mock_account = MagicMock()
    mock_account.get.side_effect = AppwriteException(
        "Invalid token signature", 401, "user_jwt_invalid"
    )
    mock_account_cls.return_value = mock_account

    headers = {
        "x-appwrite-user-id": "user_123",
        "x-appwrite-user-jwt": "invalid_token",
    }
    mock_client = MagicMock()
    with pytest.raises(AccessDeniedError) as exc_info:
        verify_caller_identity(headers, mock_client)
    assert "invalid or expired" in str(exc_info.value).lower()


@patch("src.auth.Account")
def test_verify_caller_identity_expired_jwt(mock_account_cls: MagicMock) -> None:
    mock_account = MagicMock()
    mock_account.get.side_effect = AppwriteException(
        "Token expired", 401, "user_jwt_expired"
    )
    mock_account_cls.return_value = mock_account

    headers = {
        "x-appwrite-user-id": "user_123",
        "x-appwrite-user-jwt": "expired_token",
    }
    mock_client = MagicMock()
    with pytest.raises(AccessDeniedError) as exc_info:
        verify_caller_identity(headers, mock_client)
    assert "invalid or expired" in str(exc_info.value).lower()
