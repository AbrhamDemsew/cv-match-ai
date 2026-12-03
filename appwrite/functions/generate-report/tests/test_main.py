"""Integration-style unit tests for generate-report main handler (fully mocked)."""

from __future__ import annotations

import base64
from unittest.mock import MagicMock, patch

from src.auth import CallerIdentity
from src.config import ReportConfig
from src.exceptions import (
    AccessDeniedError,
    AnalysisNotFoundError,
    ReportPersistenceError,
)
from src.main import main


class MockContext:
    def __init__(self, body=None, headers=None) -> None:
        self.req = MagicMock()
        self.req.body = body
        self.req.headers = (
            headers
            if headers is not None
            else {
                "x-appwrite-user-id": "user_1",
                "x-appwrite-user-jwt": "jwt_1",
            }
        )
        self.res = MagicMock()
        self.res.json = MagicMock(
            side_effect=lambda data, status=200: {"data": data, "status": status}
        )
        self.log = MagicMock()
        self.error = MagicMock()


def _config() -> ReportConfig:
    return ReportConfig(
        appwrite_api_key="server_key",
        appwrite_endpoint="https://fra.cloud.appwrite.io/v1",
        appwrite_project_id="proj_1",
        database_id="cvmatch",
        reports_bucket_id="reports_bucket_1",
    )


def _completed_analysis() -> dict:
    return {
        "$id": "ana_1",
        "user_id": "user_1",
        "resume_id": "res_1",
        "job_id": "job_1",
        "status": "completed",
        "compatibility_score": 80.0,
        "ats_score": 90.0,
        "requirement_coverage": 0.75,
        "scoring_version": "1.0",
        "model_id": "gemini-3.8-flash",
        "completed_at": "2026-12-02T12:00:00Z",
    }


@patch("src.main.upload_and_create_report")
@patch("src.main.generate_report_pdf")
@patch("src.main.get_recommendations")
@patch("src.main.get_requirement_matches")
@patch("src.main.get_profile_display_name")
@patch("src.main.get_job_requirements")
@patch("src.main.get_job_metadata")
@patch("src.main.get_resume_metadata")
@patch("src.main.find_existing_reports")
@patch("src.main.get_analysis")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_generates_and_stores_pdf_report_happy_path(
    mock_cfg: MagicMock,
    mock_verify: MagicMock,
    mock_get_analysis: MagicMock,
    mock_find_existing: MagicMock,
    mock_get_resume: MagicMock,
    mock_get_job: MagicMock,
    mock_get_reqs: MagicMock,
    mock_get_profile: MagicMock,
    mock_get_matches: MagicMock,
    mock_get_recs: MagicMock,
    mock_render_pdf: MagicMock,
    mock_upload_create: MagicMock,
) -> None:
    mock_cfg.return_value = _config()
    mock_verify.return_value = CallerIdentity(user_id="user_1", user_jwt="jwt_1")
    mock_get_analysis.return_value = _completed_analysis()
    mock_find_existing.return_value = []
    mock_get_resume.return_value = {"original_filename": "cv.pdf", "page_count": 2}
    mock_get_job.return_value = {"title": "Python Engineer", "company_name": "Acme"}
    mock_get_reqs.return_value = [
        {
            "$id": "req_1",
            "category": "required_skill",
            "description": "Python 3.12",
            "importance": "required",
            "weight": 2.0,
        }
    ]
    mock_get_profile.return_value = "Alex Sample"
    mock_get_matches.return_value = [
        {
            "requirement_id": "req_1",
            "status": "matched",
            "match_score": 1.0,
            "evidence": "5 years Python",
            "source_section": "Experience",
            "source_page": 1,
            "explanation": "Matched",
        }
    ]
    mock_get_recs.return_value = [
        {
            "category": "skills",
            "priority": 1,
            "title": "Quantify Impact",
            "description": "Add metrics",
            "suggested_action": "Add p99 latency",
        }
    ]
    pdf_bytes = b"%PDF-1.4 rendered"
    expected_b64 = base64.b64encode(pdf_bytes).decode("ascii")
    mock_render_pdf.return_value = pdf_bytes
    mock_upload_create.return_value = ("rep_generated", "file_generated")

    ctx = MockContext(body={"analysisId": "ana_1"})
    res = main(ctx)
    assert res["status"] == 200
    assert res["data"] == {
        "reportId": "rep_generated",
        "analysisId": "ana_1",
        "storageFileId": "file_generated",
        "status": "ready",
        "reused": False,
        "pdfBase64": expected_b64,
    }
    assert base64.b64decode(res["data"]["pdfBase64"]).startswith(b"%PDF-")
    assert expected_b64 not in str(ctx.log.mock_calls) + str(ctx.error.mock_calls)
    report_input = mock_render_pdf.call_args.args[0]
    assert report_input.compatibility_score == 80.0
    assert report_input.ats_score == 90.0
    assert report_input.cv_filename == "cv.pdf"
    assert report_input.candidate_label == "Alex Sample"


@patch("src.main.generate_report_pdf")
@patch("src.main.download_report_file")
@patch("src.main.find_existing_reports")
@patch("src.main.get_analysis")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_reuses_existing_report_to_prevent_duplicates(
    mock_cfg: MagicMock,
    mock_verify: MagicMock,
    mock_get_analysis: MagicMock,
    mock_find_existing: MagicMock,
    mock_download_file: MagicMock,
    mock_render_pdf: MagicMock,
) -> None:
    mock_cfg.return_value = _config()
    mock_verify.return_value = CallerIdentity(user_id="user_1", user_jwt="jwt_1")
    mock_get_analysis.return_value = _completed_analysis()
    mock_find_existing.return_value = [
        {"$id": "rep_existing", "storage_file_id": "file_existing"}
    ]
    cached_pdf = b"%PDF-1.4 cached"
    expected_b64 = base64.b64encode(cached_pdf).decode("ascii")
    mock_download_file.return_value = cached_pdf

    ctx = MockContext(body={"analysisId": "ana_1"})
    res = main(ctx)
    assert res["status"] == 200
    assert res["data"] == {
        "reportId": "rep_existing",
        "analysisId": "ana_1",
        "storageFileId": "file_existing",
        "status": "ready",
        "reused": True,
        "pdfBase64": expected_b64,
    }
    assert base64.b64decode(res["data"]["pdfBase64"]).startswith(b"%PDF-")
    assert expected_b64 not in str(ctx.log.mock_calls) + str(ctx.error.mock_calls)
    mock_download_file.assert_called_once()
    mock_render_pdf.assert_not_called()


@patch("src.main.delete_report_record")
@patch("src.main.delete_report_file")
@patch("src.main.upload_and_create_report")
@patch("src.main.generate_report_pdf")
@patch("src.main.get_recommendations")
@patch("src.main.get_requirement_matches")
@patch("src.main.get_profile_display_name")
@patch("src.main.get_job_requirements")
@patch("src.main.get_job_metadata")
@patch("src.main.get_resume_metadata")
@patch("src.main.find_existing_reports")
@patch("src.main.get_analysis")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_regenerate_replaces_old_report_after_success(
    mock_cfg: MagicMock,
    mock_verify: MagicMock,
    mock_get_analysis: MagicMock,
    mock_find_existing: MagicMock,
    mock_get_resume: MagicMock,
    mock_get_job: MagicMock,
    mock_get_reqs: MagicMock,
    mock_get_profile: MagicMock,
    mock_get_matches: MagicMock,
    mock_get_recs: MagicMock,
    mock_render_pdf: MagicMock,
    mock_upload_create: MagicMock,
    mock_del_file: MagicMock,
    mock_del_rec: MagicMock,
) -> None:
    mock_cfg.return_value = _config()
    mock_verify.return_value = CallerIdentity(user_id="user_1", user_jwt="jwt_1")
    mock_get_analysis.return_value = _completed_analysis()
    mock_find_existing.return_value = [
        {"$id": "rep_old", "storage_file_id": "file_old"}
    ]
    mock_get_resume.return_value = None
    mock_get_job.return_value = None
    mock_get_reqs.return_value = []
    mock_get_profile.return_value = None
    mock_get_matches.return_value = []
    mock_get_recs.return_value = []
    mock_render_pdf.return_value = b"%PDF-1.4 fresh"
    mock_upload_create.return_value = ("rep_new", "file_new")

    res = main(MockContext(body={"analysisId": "ana_1", "regenerate": True}))
    assert res["status"] == 200
    assert res["data"]["reportId"] == "rep_new"
    assert res["data"]["reused"] is False
    assert base64.b64decode(res["data"]["pdfBase64"]) == b"%PDF-1.4 fresh"
    mock_del_file.assert_called_once()
    mock_del_rec.assert_called_once()


@patch("src.main.get_analysis")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_rejects_incomplete_or_unowned_or_missing_analysis(
    mock_cfg: MagicMock,
    mock_verify: MagicMock,
    mock_get_analysis: MagicMock,
) -> None:
    mock_cfg.return_value = _config()
    mock_verify.return_value = CallerIdentity(user_id="user_1", user_jwt="jwt_1")

    # Processing analysis -> 409 ANALYSIS_NOT_COMPLETED
    mock_get_analysis.return_value = {"status": "processing", "user_id": "user_1"}
    res_proc = main(MockContext(body={"analysisId": "ana_1"}))
    assert res_proc["status"] == 409
    assert res_proc["data"]["error"] == "ANALYSIS_NOT_COMPLETED"

    # Cross-user ownership denial -> 401 ACCESS_DENIED
    mock_get_analysis.side_effect = AccessDeniedError(
        "Caller does not own this analysis record."
    )
    res_denied = main(MockContext(body={"analysisId": "ana_1"}))
    assert res_denied["status"] == 401
    assert res_denied["data"]["error"] == "ACCESS_DENIED"

    # Missing analysis -> 404 ANALYSIS_NOT_FOUND
    mock_get_analysis.side_effect = AnalysisNotFoundError()
    res_missing = main(MockContext(body={"analysisId": "ana_missing"}))
    assert res_missing["status"] == 404
    assert res_missing["data"]["error"] == "ANALYSIS_NOT_FOUND"


def test_main_rejects_malformed_body() -> None:
    res = main(MockContext(body="not valid json"))
    assert res["status"] == 400
    assert res["data"]["error"] == "INVALID_REQUEST"


def test_main_rejects_empty_and_missing_request_body() -> None:
    for empty_body in ("", "   ", None):
        ctx = MockContext(body=empty_body)
        ctx.req.body_json = None
        ctx.req.body_raw = None
        res = main(ctx)
        assert res["status"] == 400
        assert res["data"]["error"] == "INVALID_REQUEST"
        assert isinstance(res["data"]["message"], str) and res["data"]["message"]


@patch("src.main.upload_and_create_report")
@patch("src.main.generate_report_pdf")
@patch("src.main.get_recommendations")
@patch("src.main.get_requirement_matches")
@patch("src.main.get_profile_display_name")
@patch("src.main.get_job_requirements")
@patch("src.main.get_job_metadata")
@patch("src.main.get_resume_metadata")
@patch("src.main.find_existing_reports")
@patch("src.main.get_analysis")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_surfaces_safe_persistence_error(
    mock_cfg: MagicMock,
    mock_verify: MagicMock,
    mock_get_analysis: MagicMock,
    mock_find_existing: MagicMock,
    mock_get_resume: MagicMock,
    mock_get_job: MagicMock,
    mock_get_reqs: MagicMock,
    mock_get_profile: MagicMock,
    mock_get_matches: MagicMock,
    mock_get_recs: MagicMock,
    mock_render_pdf: MagicMock,
    mock_upload_create: MagicMock,
) -> None:
    mock_cfg.return_value = _config()
    mock_verify.return_value = CallerIdentity(user_id="user_1", user_jwt="jwt_1")
    mock_get_analysis.return_value = _completed_analysis()
    mock_find_existing.return_value = []
    mock_get_resume.return_value = None
    mock_get_job.return_value = None
    mock_get_reqs.return_value = []
    mock_get_profile.return_value = None
    mock_get_matches.return_value = []
    mock_get_recs.return_value = []
    mock_render_pdf.return_value = b"%PDF-1.4"
    mock_upload_create.side_effect = ReportPersistenceError()

    res = main(MockContext(body={"analysisId": "ana_1"}))
    assert res["status"] == 500
    assert res["data"]["error"] == "REPORT_PERSISTENCE_FAILED"


def test_main_missing_reports_bucket_logs_var_name_and_returns_safe_500() -> None:
    env = {
        "APPWRITE_API_KEY": "super_secret_api_key_123",
        "APPWRITE_FUNCTION_API_ENDPOINT": "https://fra.cloud.appwrite.io/v1",
        "APPWRITE_FUNCTION_PROJECT_ID": "proj_1",
    }
    ctx = MockContext(body={"analysisId": "ana_1"})
    with patch.dict("os.environ", env, clear=True):
        res = main(ctx)

    assert res["status"] == 500
    assert res["data"] == {
        "error": "INTERNAL_ERROR",
        "message": "Report service configuration is incomplete.",
    }
    ctx.error.assert_called_once()
    logged = ctx.error.call_args.args[0]
    assert "APPWRITE_REPORTS_BUCKET_ID" in logged
    assert "super_secret_api_key_123" not in logged


@patch("src.main.get_analysis")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_unhandled_exception_logs_type_and_redacted_message(
    mock_cfg: MagicMock,
    mock_verify: MagicMock,
    mock_get_analysis: MagicMock,
) -> None:
    cfg = ReportConfig(
        appwrite_api_key="secret_server_key_999",
        appwrite_endpoint="https://fra.cloud.appwrite.io/v1",
        appwrite_project_id="proj_1",
        database_id="cvmatch",
        reports_bucket_id="reports_bucket_1",
    )
    mock_cfg.return_value = cfg
    mock_verify.return_value = CallerIdentity(user_id="user_1", user_jwt="jwt_1")
    mock_get_analysis.side_effect = ValueError(
        "unexpected parser fault secret_server_key_999 "
        "eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOiIxIn0.sig"
    )

    ctx = MockContext(body={"analysisId": "ana_1"})
    res = main(ctx)

    assert res["status"] == 500
    assert res["data"] == {
        "error": "INTERNAL_ERROR",
        "message": "An unexpected error occurred while generating the report.",
    }
    ctx.error.assert_called_once()
    logged = ctx.error.call_args.args[0]
    assert "ValueError" in logged
    assert "unexpected parser fault" in logged
    assert "secret_server_key_999" not in logged
    assert "[REDACTED]" in logged
    assert "eyJhbGciOiJIUzI1NiJ9" not in logged
    assert "[REDACTED_JWT]" in logged


def test_main_unauthenticated_returns_401_even_when_config_incomplete() -> None:
    ctx = MockContext(body={"analysisId": "ana_1"}, headers={})
    with patch.dict("os.environ", {}, clear=True):
        res = main(ctx)

    assert res["status"] == 401
    assert res["data"]["error"] == "ACCESS_DENIED"
