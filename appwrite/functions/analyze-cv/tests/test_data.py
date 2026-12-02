"""Unit tests for data module (mocked Appwrite SDK)."""

from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock, patch

import pytest
from appwrite.exception import AppwriteException
from appwrite.models.document import Document
from appwrite.models.document_list import DocumentList
from src.data import (
    check_user_analysis_quota,
    download_resume_pdf,
    get_analysis,
    get_job,
    get_job_requirements,
    get_resume,
    make_server_client,
    make_user_client,
    normalize_document,
    normalize_document_list,
    update_resume_extraction_status,
)
from src.exceptions import (
    AccessDeniedError,
    AnalysisNotFoundError,
    JobNotFoundError,
    QuotaExceededError,
    ResumeNotFoundError,
)


def test_make_clients() -> None:
    u_client = make_user_client("jwt_123", "https://endpoint/v1", "proj_123")
    assert u_client is not None

    s_client = make_server_client("key_secret", "https://endpoint/v1", "proj_123")
    assert s_client is not None


def test_normalize_document_sdk_model() -> None:
    raw = {
        "$id": "doc_123",
        "$collectionId": "resumes",
        "$databaseId": "default",
        "$createdAt": "2026-01-01",
        "$updatedAt": "2026-01-01",
        "$permissions": ['read("any")'],
        "user_id": "usr_abc",
        "storage_file_id": "file_xyz",
        "original_filename": "cv.pdf",
    }
    sdk_doc = Document.with_data(raw)
    normalized = normalize_document(sdk_doc)

    assert normalized["$id"] == "doc_123"
    assert normalized["id"] == "doc_123"
    assert normalized["user_id"] == "usr_abc"
    assert normalized["storage_file_id"] == "file_xyz"
    assert normalized["original_filename"] == "cv.pdf"
    assert normalized.get("user_id") == "usr_abc"
    assert normalized.get("$id") == "doc_123"


def test_normalize_document_dict() -> None:
    raw = {"$id": "doc_456", "user_id": "usr_def", "title": "Lead"}
    normalized = normalize_document(raw)
    assert normalized == raw


def test_normalize_document_empty_or_malformed() -> None:
    assert normalize_document({}) == {}
    assert normalize_document(None) == {}
    assert normalize_document("string_not_doc") == {}


def test_normalize_document_list_sdk_model() -> None:
    raw_list = {
        "total": 2,
        "documents": [
            {"$id": "req_1", "job_id": "job_1", "requirement": "Python"},
            {"$id": "req_2", "job_id": "job_1", "requirement": "SQL"},
        ],
    }
    sdk_doc_list = DocumentList.with_data(raw_list)
    normalized_list = normalize_document_list(sdk_doc_list)

    assert len(normalized_list) == 2
    assert normalized_list[0]["$id"] == "req_1"
    assert normalized_list[0]["id"] == "req_1"
    assert normalized_list[0]["requirement"] == "Python"
    assert normalized_list[1]["$id"] == "req_2"
    assert normalized_list[1]["requirement"] == "SQL"


def test_normalize_document_list_dict() -> None:
    raw = {"documents": [{"$id": "req_1", "skill": "React"}]}
    res = normalize_document_list(raw)
    assert len(res) == 1
    assert res[0]["$id"] == "req_1"


def test_normalize_document_list_empty_or_malformed() -> None:
    assert normalize_document_list({}) == []
    assert normalize_document_list(None) == []
    assert normalize_document_list({"documents": "not_a_list"}) == []


@patch("src.data.Databases")
def test_get_resume_with_sdk_document_model_success(mock_db_cls: MagicMock) -> None:
    mock_db = MagicMock()
    mock_db.get_document.return_value = Document.with_data(
        {
            "$id": "res_model_1",
            "$collectionId": "resumes",
            "user_id": "user_123",
            "storage_file_id": "file_model_abc",
        }
    )
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    doc = get_resume(mock_client, "cvmatch", "res_model_1", "user_123")
    assert doc["$id"] == "res_model_1"
    assert doc["id"] == "res_model_1"
    assert doc["user_id"] == "user_123"
    assert doc["storage_file_id"] == "file_model_abc"
    assert doc.get("user_id") == "user_123"


@patch("src.data.Databases")
def test_get_resume_with_sdk_document_model_ownership_mismatch(
    mock_db_cls: MagicMock,
) -> None:
    mock_db = MagicMock()
    mock_db.get_document.return_value = Document.with_data(
        {
            "$id": "res_model_1",
            "$collectionId": "resumes",
            "user_id": "other_attacker",
        }
    )
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    with pytest.raises(ResumeNotFoundError):
        get_resume(mock_client, "cvmatch", "res_model_1", "user_123")


@patch("src.data.Databases")
def test_get_job_with_sdk_document_model_success(mock_db_cls: MagicMock) -> None:
    mock_db = MagicMock()
    mock_db.get_document.return_value = Document.with_data(
        {
            "$id": "job_model_1",
            "$collectionId": "jobs",
            "user_id": "user_123",
            "title": "Staff Engineer",
            "description": "Build high-scale systems",
        }
    )
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    doc = get_job(mock_client, "cvmatch", "job_model_1", "user_123")
    assert doc["$id"] == "job_model_1"
    assert doc["title"] == "Staff Engineer"
    assert doc.get("description") == "Build high-scale systems"


@patch("src.data.Databases")
def test_get_job_with_sdk_document_model_ownership_mismatch(
    mock_db_cls: MagicMock,
) -> None:
    mock_db = MagicMock()
    mock_db.get_document.return_value = Document.with_data(
        {
            "$id": "job_model_1",
            "$collectionId": "jobs",
            "user_id": "other_attacker",
            "title": "Staff Engineer",
        }
    )
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    with pytest.raises(JobNotFoundError):
        get_job(mock_client, "cvmatch", "job_model_1", "user_123")


@patch("src.data.Databases")
def test_get_job_requirements_with_sdk_document_list_success(
    mock_db_cls: MagicMock,
) -> None:
    mock_db = MagicMock()
    mock_db.list_documents.return_value = DocumentList.with_data(
        {
            "total": 2,
            "documents": [
                {"$id": "req_1", "job_id": "job_1", "description": "Python"},
                {"$id": "req_2", "job_id": "job_1", "description": "SQL"},
            ],
        }
    )
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    reqs = get_job_requirements(mock_client, "cvmatch", "job_1")
    assert len(reqs) == 2
    assert reqs[0]["$id"] == "req_1"
    assert reqs[0]["description"] == "Python"
    assert reqs[1]["$id"] == "req_2"
    assert reqs[1]["description"] == "SQL"


@patch("src.data.Databases")
def test_get_resume_success(mock_db_cls: MagicMock) -> None:
    mock_db = MagicMock()
    mock_db.get_document.return_value = {
        "$id": "res_1",
        "user_id": "user_123",
        "storage_file_id": "file_abc",
    }
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    doc = get_resume(mock_client, "cvmatch", "res_1", "user_123")
    assert doc["$id"] == "res_1"
    assert doc["storage_file_id"] == "file_abc"


@patch("src.data.Databases")
def test_get_resume_ownership_mismatch(mock_db_cls: MagicMock) -> None:
    mock_db = MagicMock()
    mock_db.get_document.return_value = {
        "$id": "res_1",
        "user_id": "other_user",
    }
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    with pytest.raises(ResumeNotFoundError):
        get_resume(mock_client, "cvmatch", "res_1", "user_123")


@patch("src.data.Databases")
def test_get_resume_not_found(mock_db_cls: MagicMock) -> None:
    mock_db = MagicMock()
    mock_db.get_document.side_effect = AppwriteException(
        "Not found", 404, "document_not_found"
    )
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    with pytest.raises(ResumeNotFoundError):
        get_resume(mock_client, "cvmatch", "res_1", "user_123")


@patch("src.data.Databases")
def test_get_resume_access_denied(mock_db_cls: MagicMock) -> None:
    mock_db = MagicMock()
    mock_db.get_document.side_effect = AppwriteException(
        "Denied", 401, "general_unauthorized_scope"
    )
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    with pytest.raises(AccessDeniedError):
        get_resume(mock_client, "cvmatch", "res_1", "user_123")


@patch("src.data.Storage")
def test_download_resume_pdf_success(mock_storage_cls: MagicMock) -> None:
    mock_storage = MagicMock()
    mock_storage.get_file_download.return_value = b"%PDF-1.4 test bytes"
    mock_storage_cls.return_value = mock_storage

    mock_client = MagicMock()
    data = download_resume_pdf(mock_client, "resumes", "file_123")
    assert data.startswith(b"%PDF-")


@patch("src.data.Storage")
def test_download_resume_pdf_not_found(mock_storage_cls: MagicMock) -> None:
    mock_storage = MagicMock()
    mock_storage.get_file_download.side_effect = AppwriteException("Not found", 404)
    mock_storage_cls.return_value = mock_storage

    mock_client = MagicMock()
    with pytest.raises(ResumeNotFoundError):
        download_resume_pdf(mock_client, "resumes", "file_123")


@patch("src.data.Databases")
def test_get_job_success(mock_db_cls: MagicMock) -> None:
    mock_db = MagicMock()
    mock_db.get_document.return_value = {
        "$id": "job_1",
        "user_id": "user_123",
        "title": "Engineer",
    }
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    doc = get_job(mock_client, "cvmatch", "job_1", "user_123")
    assert doc["title"] == "Engineer"


@patch("src.data.Databases")
def test_get_job_ownership_mismatch(mock_db_cls: MagicMock) -> None:
    mock_db = MagicMock()
    mock_db.get_document.return_value = {
        "$id": "job_1",
        "user_id": "other_user",
        "title": "Engineer",
    }
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    with pytest.raises(JobNotFoundError):
        get_job(mock_client, "cvmatch", "job_1", "user_123")


@patch("src.data.Databases")
def test_get_job_requirements_success(mock_db_cls: MagicMock) -> None:
    mock_db = MagicMock()
    mock_db.list_documents.return_value = {
        "documents": [
            {"$id": "req_1", "description": "Python"},
            {"$id": "req_2", "description": "SQL"},
        ]
    }
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    reqs = get_job_requirements(mock_client, "cvmatch", "job_1")
    assert len(reqs) == 2
    assert reqs[0]["$id"] == "req_1"


@patch("src.data.Databases")
def test_update_resume_extraction_status(mock_db_cls: MagicMock) -> None:
    mock_db = MagicMock()
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    update_resume_extraction_status(mock_client, "cvmatch", "res_1", 2, "completed")
    mock_db.update_document.assert_called_once()


@patch("src.data.Databases")
def test_get_analysis_success(mock_db_cls: MagicMock) -> None:
    mock_db = MagicMock()
    mock_db.get_document.return_value = {
        "$id": "analysis_1",
        "user_id": "user_123",
        "resume_id": "res_1",
        "job_id": "job_1",
        "status": "processing",
    }
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    doc = get_analysis(mock_client, "cvmatch", "analysis_1", "user_123")
    assert doc["$id"] == "analysis_1"
    assert doc["status"] == "processing"
    assert doc["resume_id"] == "res_1"


@patch("src.data.Databases")
def test_get_analysis_with_sdk_document_model_success(mock_db_cls: MagicMock) -> None:
    mock_db = MagicMock()
    mock_db.get_document.return_value = Document.with_data(
        {
            "$id": "analysis_model_1",
            "$collectionId": "analyses",
            "user_id": "user_123",
            "resume_id": "res_1",
            "job_id": "job_1",
            "status": "processing",
        }
    )
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    doc = get_analysis(mock_client, "cvmatch", "analysis_model_1", "user_123")
    assert doc["$id"] == "analysis_model_1"
    assert doc["user_id"] == "user_123"
    assert doc["status"] == "processing"


@patch("src.data.Databases")
def test_get_analysis_not_found(mock_db_cls: MagicMock) -> None:
    mock_db = MagicMock()
    mock_db.get_document.side_effect = AppwriteException(
        "Not found", 404, "document_not_found"
    )
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    with pytest.raises(AnalysisNotFoundError):
        get_analysis(mock_client, "cvmatch", "analysis_1", "user_123")


@patch("src.data.Databases")
def test_get_analysis_access_denied(mock_db_cls: MagicMock) -> None:
    mock_db = MagicMock()
    mock_db.get_document.side_effect = AppwriteException(
        "Forbidden", 403, "general_access_forbidden"
    )
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    with pytest.raises(AccessDeniedError):
        get_analysis(mock_client, "cvmatch", "analysis_1", "user_123")


@patch("src.data.Databases")
def test_get_analysis_ownership_mismatch(mock_db_cls: MagicMock) -> None:
    mock_db = MagicMock()
    mock_db.get_document.return_value = {
        "$id": "analysis_1",
        "user_id": "other_attacker",
        "status": "processing",
    }
    mock_db_cls.return_value = mock_db

    mock_client = MagicMock()
    with pytest.raises(AccessDeniedError):
        get_analysis(mock_client, "cvmatch", "analysis_1", "user_123")


def test_normalize_document_preserves_timestamps() -> None:
    raw = {
        "$id": "doc_ts",
        "$createdAt": "2026-12-02T09:00:00.000Z",
        "$updatedAt": "2026-12-02T09:05:00.000Z",
        "user_id": "usr_1",
    }
    sdk_doc = Document.with_data(raw)
    normalized = normalize_document(sdk_doc)
    assert normalized["$createdAt"] == "2026-12-02T09:00:00.000Z"
    assert normalized["$updatedAt"] == "2026-12-02T09:05:00.000Z"


@patch("src.data.Databases")
def test_check_user_analysis_quota_allows_below_limits_and_excludes_current_and_quota_failures(
    mock_db_cls: MagicMock,
) -> None:
    now = datetime(2026, 12, 2, 12, 0, 0, tzinfo=UTC)
    recent_ts = (now - timedelta(minutes=10)).isoformat().replace("+00:00", "Z")
    earlier_today_ts = (now - timedelta(hours=3)).isoformat().replace("+00:00", "Z")

    docs = [
        {"$id": "a_current", "status": "processing", "$createdAt": recent_ts},
        {
            "$id": "a_quota_err",
            "status": "failed",
            "error_code": "QUOTA_EXCEEDED",
            "$createdAt": recent_ts,
        },
    ]
    # Add 9 recent runs (below hourly limit of 10 once exclusions apply) + 10 earlier today (19 daily < 30)
    for i in range(9):
        docs.append(
            {"$id": f"a_recent_{i}", "status": "completed", "$createdAt": recent_ts}
        )
    for i in range(10):
        docs.append(
            {"$id": f"a_day_{i}", "status": "completed", "$createdAt": earlier_today_ts}
        )

    mock_db = MagicMock()
    mock_db.list_documents.return_value = {"documents": docs}
    mock_db_cls.return_value = mock_db

    check_user_analysis_quota(
        MagicMock(),
        "cvmatch",
        "user_123",
        hourly_limit=10,
        daily_limit=30,
        exclude_analysis_id="a_current",
        now=now,
    )


@patch("src.data.Databases")
def test_check_user_analysis_quota_blocks_hourly_and_daily_limits(
    mock_db_cls: MagicMock,
) -> None:
    now = datetime(2026, 12, 2, 12, 0, 0, tzinfo=UTC)
    recent_ts = (now - timedelta(minutes=15)).isoformat().replace("+00:00", "Z")
    older_ts = (now - timedelta(hours=5)).isoformat().replace("+00:00", "Z")

    mock_db = MagicMock()
    mock_db_cls.return_value = mock_db

    # 10 within last hour -> triggers hourly QuotaExceededError
    mock_db.list_documents.return_value = {
        "documents": [
            {"$id": f"h_{i}", "status": "completed", "$createdAt": recent_ts}
            for i in range(10)
        ]
    }
    with pytest.raises(QuotaExceededError) as hourly_exc:
        check_user_analysis_quota(
            MagicMock(),
            "cvmatch",
            "user_123",
            hourly_limit=10,
            daily_limit=30,
            now=now,
        )
    assert "Hourly" in hourly_exc.value.message

    # 2 recent + 28 earlier today = 30 -> triggers daily QuotaExceededError
    mock_db.list_documents.return_value = {
        "documents": [
            {"$id": f"r_{i}", "status": "completed", "$createdAt": recent_ts}
            for i in range(2)
        ]
        + [
            {"$id": f"d_{i}", "status": "completed", "$createdAt": older_ts}
            for i in range(28)
        ]
    }
    with pytest.raises(QuotaExceededError) as daily_exc:
        check_user_analysis_quota(
            MagicMock(),
            "cvmatch",
            "user_123",
            hourly_limit=10,
            daily_limit=30,
            now=now,
        )
    assert "Daily" in daily_exc.value.message
