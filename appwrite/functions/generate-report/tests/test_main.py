"""Integration-style unit tests for generate-report main handler (fully mocked)."""

from __future__ import annotations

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
        self.req.headers = headers or {
            "x-appwrite-user-id": "user_1",
            "x-appwrite-user-jwt": "jwt_1",
        }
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
    mock_render_pdf.return_value = b"%PDF-1.4 rendered"
    mock_upload_create.return_value = ("rep_generated", "file_generated")

    res = main(MockContext(body={"analysisId": "ana_1"}))
    assert res["status"] == 200
    assert res["data"] == {
        "reportId": "rep_generated",
        "analysisId": "ana_1",
        "storageFileId": "file_generated",
        "status": "ready",
        "reused": False,
    }
    report_input = mock_render_pdf.call_args.args[0]
    assert report_input.compatibility_score == 80.0
    assert report_input.ats_score == 90.0
    assert report_input.cv_filename == "cv.pdf"
    assert report_input.candidate_label == "Alex Sample"


@patch("src.main.generate_report_pdf")
@patch("src.main.report_file_exists")
@patch("src.main.find_existing_reports")
@patch("src.main.get_analysis")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_reuses_existing_report_to_prevent_duplicates(
    mock_cfg: MagicMock,
    mock_verify: MagicMock,
    mock_get_analysis: MagicMock,
    mock_find_existing: MagicMock,
    mock_file_exists: MagicMock,
    mock_render_pdf: MagicMock,
) -> None:
    mock_cfg.return_value = _config()
    mock_verify.return_value = CallerIdentity(user_id="user_1", user_jwt="jwt_1")
    mock_get_analysis.return_value = _completed_analysis()
    mock_find_existing.return_value = [
        {"$id": "rep_existing", "storage_file_id": "file_existing"}
    ]
    mock_file_exists.return_value = True

    res = main(MockContext(body={"analysisId": "ana_1"}))
    assert res["status"] == 200
    assert res["data"] == {
        "reportId": "rep_existing",
        "analysisId": "ana_1",
        "storageFileId": "file_existing",
        "status": "ready",
        "reused": True,
    }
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
