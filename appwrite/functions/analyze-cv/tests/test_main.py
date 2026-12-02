"""Integration-style unit tests for analyze-cv main function handler (all external systems mocked)."""

from unittest.mock import MagicMock, patch

import pytest
from cvmatch_core.models.extraction import ExtractionResult, ExtractionStatus
from src.auth import CallerIdentity
from src.exceptions import (
    AccessDeniedError,
    AIRateLimitError,
    AnalysisValidationError,
    JobNotFoundError,
    QuotaExceededError,
    ResumeNotFoundError,
)
from src.main import main
from src.schemas import (
    ATSSignals,
    CVProfile,
    CVSkill,
    GeminiAnalysisOutput,
    RecommendationItem,
    RequirementMatchResult,
)


@pytest.fixture(autouse=True)
def _default_quota_pass(monkeypatch: pytest.MonkeyPatch) -> MagicMock:
    """Bypass real Appwrite quota queries across existing unit tests unless overridden."""
    mock_fn = MagicMock(return_value=None)
    monkeypatch.setattr("src.main.check_user_analysis_quota", mock_fn)
    return mock_fn


class MockContext:
    def __init__(self, body=None, headers=None) -> None:
        self.req = MagicMock()
        self.req.body = body
        self.req.headers = headers or {
            "x-appwrite-user-id": "user_test_123",
            "x-appwrite-user-jwt": "jwt_test_token",
        }
        self.res = MagicMock()
        self.res.json = MagicMock(
            side_effect=lambda data, status=200: {"data": data, "status": status}
        )
        self.log = MagicMock()
        self.error = MagicMock()


SAMPLE_AI_OUTPUT = GeminiAnalysisOutput(
    cv_profile=CVProfile(
        professional_summary="Senior Engineer",
        skills=[
            CVSkill(
                name="Python", evidence="5 years experience", section="Skills", page=1
            )
        ],
    ),
    requirement_matches=[
        RequirementMatchResult(
            requirement_id="req_1",
            status="matched",
            match_score=1.0,
            evidence="5 years experience",
            source_section="Skills",
            source_page=1,
            explanation="Strong match",
        )
    ],
    strengths=["Python proficiency"],
    improvement_areas=["None"],
    recommendations=[
        RecommendationItem(
            category="skills",
            priority=1,
            title="Expand projects",
            description="Add project metrics",
        )
    ],
    ats_signals=ATSSignals(),
)


@patch("src.main.update_resume_extraction_status")
@patch("src.main.update_analysis_completed")
@patch("src.main.save_recommendations")
@patch("src.main.save_requirement_matches")
@patch("src.main.analyze_cv_with_gemini")
@patch("src.main.create_analysis_record")
@patch("src.main.extract_pdf")
@patch("src.main.download_resume_pdf")
@patch("src.main.get_job_requirements")
@patch("src.main.get_job")
@patch("src.main.get_resume")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_happy_path(
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_get_resume: MagicMock,
    mock_get_job: MagicMock,
    mock_get_reqs: MagicMock,
    mock_download_pdf: MagicMock,
    mock_extract_pdf: MagicMock,
    mock_create_analysis: MagicMock,
    mock_ai: MagicMock,
    mock_save_matches: MagicMock,
    mock_save_recs: MagicMock,
    mock_update_completed: MagicMock,
    mock_update_resume: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity(
        user_id="user_test_123", user_jwt="jwt_test_token"
    )
    # Setup mocks
    cfg = MagicMock()
    cfg.appwrite_endpoint = "https://endpoint/v1"
    cfg.appwrite_project_id = "project_1"
    cfg.appwrite_api_key = "key_secret"
    cfg.gemini_api_key = "gemini_secret"
    cfg.gemini_model = "gemini-3.8-flash"
    cfg.database_id = "cvmatch"
    cfg.resumes_bucket_id = "resumes"
    cfg.scoring_version = "1.0"
    mock_load_cfg.return_value = cfg

    mock_get_resume.return_value = {
        "$id": "res_1",
        "user_id": "user_test_123",
        "storage_file_id": "file_123",
        "original_filename": "resume.pdf",
    }
    mock_get_job.return_value = {
        "$id": "job_1",
        "user_id": "user_test_123",
        "title": "Senior Python Engineer",
        "description": "Job description text",
        "responsibilities": "Build systems",
    }
    mock_get_reqs.return_value = [
        {"$id": "req_1", "category": "required_skill", "description": "Python"}
    ]
    mock_download_pdf.return_value = b"%PDF-1.4 sample content"
    mock_extract_pdf.return_value = ExtractionResult(
        status=ExtractionStatus.SUCCESS,
        page_count=2,
        full_text="John Doe Senior Python Engineer with 5 years experience.",
        char_count=60,
    )
    mock_create_analysis.return_value = "analysis_generated_id_123"
    mock_ai.return_value = (SAMPLE_AI_OUTPUT, "gemini-3.8-flash")

    context = MockContext(body={"resumeId": "res_1", "jobId": "job_1"})
    response = main(context)

    assert response["status"] == 200
    assert response["data"]["analysisId"] == "analysis_generated_id_123"
    assert response["data"]["status"] == "completed"

    mock_create_analysis.assert_called_once()
    mock_save_matches.assert_called_once()
    mock_save_recs.assert_called_once()
    mock_update_completed.assert_called_once()
    assert mock_update_completed.call_args[0][5] == "gemini-3.8-flash"
    mock_update_resume.assert_called_once()


@patch("src.main.update_resume_extraction_status")
@patch("src.main.update_analysis_completed")
@patch("src.main.save_recommendations")
@patch("src.main.save_requirement_matches")
@patch("src.main.analyze_cv_with_gemini")
@patch("src.main.create_analysis_record")
@patch("src.main.extract_pdf")
@patch("src.main.download_resume_pdf")
@patch("src.main.get_job_requirements")
@patch("src.main.get_job")
@patch("src.main.get_resume")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_persists_actual_fallback_model_id(
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_get_resume: MagicMock,
    mock_get_job: MagicMock,
    mock_get_reqs: MagicMock,
    mock_download_pdf: MagicMock,
    mock_extract_pdf: MagicMock,
    mock_create_analysis: MagicMock,
    mock_ai: MagicMock,
    mock_save_matches: MagicMock,
    mock_save_recs: MagicMock,
    mock_update_completed: MagicMock,
    mock_update_resume: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity(
        user_id="user_test_123", user_jwt="jwt_test_token"
    )
    cfg = MagicMock()
    cfg.appwrite_endpoint = "https://endpoint/v1"
    cfg.appwrite_project_id = "project_1"
    cfg.appwrite_api_key = "key_secret"
    cfg.gemini_api_key = "gemini_secret"
    cfg.gemini_model = "gemini-3.8-flash"
    cfg.fallback_models = ("gemini-3.8-flash", "gemini-3.1-flash-lite")
    cfg.database_id = "cvmatch"
    cfg.resumes_bucket_id = "resumes"
    cfg.scoring_version = "1.0"
    mock_load_cfg.return_value = cfg

    mock_get_resume.return_value = {
        "$id": "res_1",
        "user_id": "user_test_123",
        "storage_file_id": "file_123",
        "original_filename": "resume.pdf",
    }
    mock_get_job.return_value = {
        "$id": "job_1",
        "user_id": "user_test_123",
        "title": "Senior Python Engineer",
        "description": "Job description text",
        "responsibilities": "Build systems",
    }
    mock_get_reqs.return_value = []
    mock_download_pdf.return_value = b"%PDF"
    mock_extract_pdf.return_value = ExtractionResult(
        status=ExtractionStatus.SUCCESS,
        page_count=1,
        full_text="Resume text with enough characters.",
        char_count=35,
    )
    mock_create_analysis.return_value = "analysis_fallback_123"
    # Secondary model succeeded
    mock_ai.return_value = (SAMPLE_AI_OUTPUT, "gemini-3.1-flash-lite")

    context = MockContext(body={"resumeId": "res_1", "jobId": "job_1"})
    response = main(context)

    assert response["status"] == 200
    mock_update_completed.assert_called_once()
    # Confirm fallback model ID is passed to update_analysis_completed
    assert mock_update_completed.call_args[0][5] == "gemini-3.1-flash-lite"


def test_main_malformed_request_body() -> None:
    context = MockContext(body="not a json payload")
    response = main(context)
    assert response["status"] == 400
    assert response["data"]["error"] == "INTERNAL_ERROR"


def test_main_missing_jwt_access_denied() -> None:
    context = MockContext(
        body={"resumeId": "res_1", "jobId": "job_1"},
        headers={"x-appwrite-user-id": "user_123"},  # missing x-appwrite-user-jwt
    )
    response = main(context)
    assert response["status"] == 401
    assert response["data"]["error"] == "ACCESS_DENIED"


@patch("src.main.get_resume")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_resume_not_found(
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_get_resume: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity("user_test_123", "jwt_token")
    mock_get_resume.side_effect = ResumeNotFoundError()
    context = MockContext(body={"resumeId": "res_not_found", "jobId": "job_1"})
    response = main(context)
    assert response["status"] == 404
    assert response["data"]["error"] == "RESUME_NOT_FOUND"


@patch("src.main.get_job")
@patch("src.main.get_resume")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_job_not_found(
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_get_resume: MagicMock,
    mock_get_job: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity("user_test_123", "jwt_token")
    mock_get_resume.return_value = {"$id": "res_1", "storage_file_id": "file_1"}
    mock_get_job.side_effect = JobNotFoundError()
    context = MockContext(body={"resumeId": "res_1", "jobId": "job_not_found"})
    response = main(context)
    assert response["status"] == 404
    assert response["data"]["error"] == "JOB_NOT_FOUND"


def test_main_identity_verification_failed() -> None:
    with (
        patch("src.main.verify_caller_identity") as mock_verify_auth,
        patch("src.main.load_config"),
    ):
        mock_verify_auth.side_effect = AccessDeniedError("Mismatched identity")
        context = MockContext(body={"resumeId": "res_1", "jobId": "job_1"})
        response = main(context)
        assert response["status"] == 401
        assert response["data"]["error"] == "ACCESS_DENIED"


@patch("src.main.download_resume_pdf")
@patch("src.main.get_job_requirements")
@patch("src.main.get_job")
@patch("src.main.get_resume")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
@patch("src.main.extract_pdf")
def test_main_image_only_pdf_returns_pdf_text_not_found(
    mock_extract_pdf: MagicMock,
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_get_resume: MagicMock,
    mock_get_job: MagicMock,
    mock_get_reqs: MagicMock,
    mock_download_pdf: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity("user_test_123", "jwt_token")
    mock_get_resume.return_value = {"$id": "res_1", "storage_file_id": "file_1"}
    mock_get_job.return_value = {"$id": "job_1"}
    mock_get_reqs.return_value = []
    mock_download_pdf.return_value = b"%PDF-scanned"
    # PDF extraction detects image-only PDF
    mock_extract_pdf.return_value = ExtractionResult(
        status=ExtractionStatus.NO_TEXT,
        page_count=3,
        full_text="",
        char_count=0,
    )

    context = MockContext(body={"resumeId": "res_1", "jobId": "job_1"})
    response = main(context)
    assert response["status"] == 422
    assert response["data"]["error"] == "PDF_TEXT_NOT_FOUND"


@patch("src.main.update_analysis_failed")
@patch("src.main.analyze_cv_with_gemini")
@patch("src.main.create_analysis_record")
@patch("src.main.extract_pdf")
@patch("src.main.download_resume_pdf")
@patch("src.main.get_job_requirements")
@patch("src.main.get_job")
@patch("src.main.get_resume")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_gemini_rate_limit_updates_analysis_to_failed(
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_get_resume: MagicMock,
    mock_get_job: MagicMock,
    mock_get_reqs: MagicMock,
    mock_download_pdf: MagicMock,
    mock_extract_pdf: MagicMock,
    mock_create_analysis: MagicMock,
    mock_ai: MagicMock,
    mock_update_failed: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity("user_test_123", "jwt_token")
    mock_get_resume.return_value = {"$id": "res_1", "storage_file_id": "file_1"}
    mock_get_job.return_value = {"$id": "job_1"}
    mock_get_reqs.return_value = []
    mock_download_pdf.return_value = b"%PDF"
    mock_extract_pdf.return_value = ExtractionResult(
        status=ExtractionStatus.SUCCESS,
        page_count=1,
        full_text="Valid resume content with plenty of text.",
        char_count=45,
    )
    mock_create_analysis.return_value = "analysis_to_fail"
    mock_ai.side_effect = AIRateLimitError()

    context = MockContext(body={"resumeId": "res_1", "jobId": "job_1"})
    response = main(context)

    assert response["status"] == 429
    assert response["data"]["error"] == "AI_RATE_LIMIT"
    mock_update_failed.assert_called_once()
    assert mock_update_failed.call_args[0][4] == "AI_RATE_LIMIT"


@patch("src.main.update_analysis_failed")
@patch("src.main.analyze_cv_with_gemini")
@patch("src.main.create_analysis_record")
@patch("src.main.extract_pdf")
@patch("src.main.download_resume_pdf")
@patch("src.main.get_job_requirements")
@patch("src.main.get_job")
@patch("src.main.get_resume")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_validation_error_updates_analysis_to_failed(
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_get_resume: MagicMock,
    mock_get_job: MagicMock,
    mock_get_reqs: MagicMock,
    mock_download_pdf: MagicMock,
    mock_extract_pdf: MagicMock,
    mock_create_analysis: MagicMock,
    mock_ai: MagicMock,
    mock_update_failed: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity("user_test_123", "jwt_token")
    mock_get_resume.return_value = {"$id": "res_1", "storage_file_id": "file_1"}
    mock_get_job.return_value = {"$id": "job_1"}
    mock_get_reqs.return_value = []
    mock_download_pdf.return_value = b"%PDF"
    mock_extract_pdf.return_value = ExtractionResult(
        status=ExtractionStatus.SUCCESS,
        page_count=1,
        full_text="Valid resume content with plenty of text.",
        char_count=45,
    )
    mock_create_analysis.return_value = "analysis_to_fail"
    mock_ai.side_effect = AnalysisValidationError("Schema error")

    context = MockContext(body={"resumeId": "res_1", "jobId": "job_1"})
    response = main(context)

    assert response["status"] == 502
    assert response["data"]["error"] == "ANALYSIS_VALIDATION_ERROR"
    mock_update_failed.assert_called_once()
    assert mock_update_failed.call_args[0][4] == "ANALYSIS_VALIDATION_ERROR"


@patch("src.main.get_analysis")
@patch("src.main.update_resume_extraction_status")
@patch("src.main.update_analysis_completed")
@patch("src.main.save_recommendations")
@patch("src.main.save_requirement_matches")
@patch("src.main.analyze_cv_with_gemini")
@patch("src.main.create_analysis_record")
@patch("src.main.extract_pdf")
@patch("src.main.download_resume_pdf")
@patch("src.main.get_job_requirements")
@patch("src.main.get_job")
@patch("src.main.get_resume")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_async_precreated_analysis_id_happy_path(
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_get_resume: MagicMock,
    mock_get_job: MagicMock,
    mock_get_reqs: MagicMock,
    mock_download_pdf: MagicMock,
    mock_extract_pdf: MagicMock,
    mock_create_analysis: MagicMock,
    mock_ai: MagicMock,
    mock_save_matches: MagicMock,
    mock_save_recs: MagicMock,
    mock_update_completed: MagicMock,
    mock_update_resume: MagicMock,
    mock_get_analysis: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity(
        user_id="user_test_123", user_jwt="jwt_test_token"
    )
    cfg = MagicMock()
    cfg.appwrite_endpoint = "https://endpoint/v1"
    cfg.appwrite_project_id = "project_1"
    cfg.appwrite_api_key = "key_secret"
    cfg.gemini_api_key = "gemini_secret"
    cfg.gemini_model = "gemini-3.8-flash"
    cfg.fallback_models = ("gemini-3.8-flash", "gemini-3.1-flash-lite")
    cfg.database_id = "cvmatch"
    cfg.resumes_bucket_id = "resumes"
    cfg.scoring_version = "1.0"
    mock_load_cfg.return_value = cfg

    mock_get_analysis.return_value = {
        "$id": "analysis_precreated_123",
        "user_id": "user_test_123",
        "resume_id": "res_1",
        "job_id": "job_1",
        "status": "processing",
    }
    mock_get_resume.return_value = {
        "$id": "res_1",
        "user_id": "user_test_123",
        "storage_file_id": "file_123",
        "original_filename": "resume.pdf",
    }
    mock_get_job.return_value = {
        "$id": "job_1",
        "user_id": "user_test_123",
        "title": "Senior Python Engineer",
        "description": "Job description",
        "responsibilities": "Build systems",
    }
    mock_get_reqs.return_value = []
    mock_download_pdf.return_value = b"%PDF-1.4 sample content"
    mock_extract_pdf.return_value = ExtractionResult(
        status=ExtractionStatus.SUCCESS,
        page_count=1,
        full_text="Candidate with extensive Python engineering experience.",
        char_count=55,
    )
    mock_ai.return_value = (SAMPLE_AI_OUTPUT, "gemini-3.8-flash")

    context = MockContext(
        body={
            "analysisId": "analysis_precreated_123",
            "resumeId": "res_1",
            "jobId": "job_1",
        }
    )
    response = main(context)

    assert response["status"] == 200
    assert response["data"]["analysisId"] == "analysis_precreated_123"
    assert response["data"]["status"] == "completed"

    # Crucial: create_analysis_record must NOT be called for pre-created rows
    mock_create_analysis.assert_not_called()
    mock_update_completed.assert_called_once()
    assert mock_update_completed.call_args[0][2] == "analysis_precreated_123"


@patch("src.main.get_analysis")
@patch("src.main.analyze_cv_with_gemini")
@patch("src.main.create_analysis_record")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_duplicate_execution_already_completed(
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_create_analysis: MagicMock,
    mock_ai: MagicMock,
    mock_get_analysis: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity(
        user_id="user_test_123", user_jwt="jwt_test_token"
    )
    cfg = MagicMock()
    cfg.appwrite_endpoint = "https://endpoint/v1"
    cfg.appwrite_project_id = "project_1"
    cfg.appwrite_api_key = "key_secret"
    cfg.database_id = "cvmatch"
    mock_load_cfg.return_value = cfg

    mock_get_analysis.return_value = {
        "$id": "analysis_already_done",
        "user_id": "user_test_123",
        "resume_id": "res_1",
        "job_id": "job_1",
        "status": "completed",
    }

    context = MockContext(
        body={
            "analysisId": "analysis_already_done",
            "resumeId": "res_1",
            "jobId": "job_1",
        }
    )
    response = main(context)

    assert response["status"] == 200
    assert response["data"]["analysisId"] == "analysis_already_done"
    assert response["data"]["status"] == "completed"
    mock_ai.assert_not_called()
    mock_create_analysis.assert_not_called()


@patch("src.main.get_analysis")
@patch("src.main.analyze_cv_with_gemini")
@patch("src.main.create_analysis_record")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_duplicate_execution_already_failed(
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_create_analysis: MagicMock,
    mock_ai: MagicMock,
    mock_get_analysis: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity(
        user_id="user_test_123", user_jwt="jwt_test_token"
    )
    cfg = MagicMock()
    cfg.appwrite_endpoint = "https://endpoint/v1"
    cfg.appwrite_project_id = "project_1"
    cfg.appwrite_api_key = "key_secret"
    cfg.database_id = "cvmatch"
    mock_load_cfg.return_value = cfg

    mock_get_analysis.return_value = {
        "$id": "analysis_already_failed",
        "user_id": "user_test_123",
        "resume_id": "res_1",
        "job_id": "job_1",
        "status": "failed",
        "error_code": "PDF_TEXT_NOT_FOUND",
    }

    context = MockContext(
        body={
            "analysisId": "analysis_already_failed",
            "resumeId": "res_1",
            "jobId": "job_1",
        }
    )
    response = main(context)

    assert response["status"] == 200
    assert response["data"]["analysisId"] == "analysis_already_failed"
    assert response["data"]["status"] == "failed"
    assert response["data"]["error"] == "PDF_TEXT_NOT_FOUND"
    mock_ai.assert_not_called()


@patch("src.main.get_analysis")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_precreated_analysis_parameter_mismatch(
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_get_analysis: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity(
        user_id="user_test_123", user_jwt="jwt_test_token"
    )
    cfg = MagicMock()
    cfg.appwrite_endpoint = "https://endpoint/v1"
    cfg.appwrite_project_id = "project_1"
    cfg.appwrite_api_key = "key_secret"
    cfg.database_id = "cvmatch"
    mock_load_cfg.return_value = cfg

    # Row is linked to res_different, but request asks for res_1
    mock_get_analysis.return_value = {
        "$id": "analysis_mismatch",
        "user_id": "user_test_123",
        "resume_id": "res_different",
        "job_id": "job_1",
        "status": "processing",
    }

    context = MockContext(
        body={
            "analysisId": "analysis_mismatch",
            "resumeId": "res_1",
            "jobId": "job_1",
        }
    )
    response = main(context)

    assert response["status"] == 401
    assert response["data"]["error"] == "ACCESS_DENIED"


@patch("src.main.update_analysis_failed")
@patch("src.main.get_analysis")
@patch("src.main.analyze_cv_with_gemini")
@patch("src.main.create_analysis_record")
@patch("src.main.extract_pdf")
@patch("src.main.download_resume_pdf")
@patch("src.main.get_job_requirements")
@patch("src.main.get_job")
@patch("src.main.get_resume")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_precreated_analysis_gemini_error_updates_failed(
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_get_resume: MagicMock,
    mock_get_job: MagicMock,
    mock_get_reqs: MagicMock,
    mock_download_pdf: MagicMock,
    mock_extract_pdf: MagicMock,
    mock_create_analysis: MagicMock,
    mock_ai: MagicMock,
    mock_get_analysis: MagicMock,
    mock_update_failed: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity(
        user_id="user_test_123", user_jwt="jwt_test_token"
    )
    cfg = MagicMock()
    cfg.appwrite_endpoint = "https://endpoint/v1"
    cfg.appwrite_project_id = "project_1"
    cfg.appwrite_api_key = "key_secret"
    cfg.gemini_api_key = "gemini_secret"
    cfg.gemini_model = "gemini-3.8-flash"
    cfg.fallback_models = ("gemini-3.8-flash",)
    cfg.database_id = "cvmatch"
    cfg.resumes_bucket_id = "resumes"
    cfg.scoring_version = "1.0"
    mock_load_cfg.return_value = cfg

    mock_get_analysis.return_value = {
        "$id": "analysis_async_fail",
        "user_id": "user_test_123",
        "resume_id": "res_1",
        "job_id": "job_1",
        "status": "processing",
    }
    mock_get_resume.return_value = {"$id": "res_1", "storage_file_id": "file_1"}
    mock_get_job.return_value = {"$id": "job_1"}
    mock_get_reqs.return_value = []
    mock_download_pdf.return_value = b"%PDF"
    mock_extract_pdf.return_value = ExtractionResult(
        status=ExtractionStatus.SUCCESS,
        page_count=1,
        full_text="Valid resume content with plenty of text.",
        char_count=45,
    )
    mock_ai.side_effect = AIRateLimitError()

    context = MockContext(
        body={
            "analysisId": "analysis_async_fail",
            "resumeId": "res_1",
            "jobId": "job_1",
        }
    )
    response = main(context)

    assert response["status"] == 429
    assert response["data"]["error"] == "AI_RATE_LIMIT"
    mock_create_analysis.assert_not_called()
    mock_update_failed.assert_called_once()
    assert mock_update_failed.call_args[0][2] == "analysis_async_fail"
    assert mock_update_failed.call_args[0][4] == "AI_RATE_LIMIT"


@patch("src.main.get_analysis")
@patch("src.main.analyze_cv_with_gemini")
@patch("src.main.create_analysis_record")
@patch("src.main.extract_pdf")
@patch("src.main.download_resume_pdf")
@patch("src.main.get_job_requirements")
@patch("src.main.get_job")
@patch("src.main.get_resume")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_concurrent_execution_completed_before_ai(
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_get_resume: MagicMock,
    mock_get_job: MagicMock,
    mock_get_reqs: MagicMock,
    mock_download_pdf: MagicMock,
    mock_extract_pdf: MagicMock,
    mock_create_analysis: MagicMock,
    mock_ai: MagicMock,
    mock_get_analysis: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity("user_test_123", "jwt_token")
    cfg = MagicMock()
    cfg.appwrite_endpoint = "https://endpoint/v1"
    cfg.appwrite_project_id = "project_1"
    cfg.appwrite_api_key = "key_secret"
    cfg.database_id = "cvmatch"
    cfg.resumes_bucket_id = "resumes"
    cfg.scoring_version = "1.0"
    mock_load_cfg.return_value = cfg

    # 1st call (Check 1): processing; 2nd call (Check 2 pre-AI): completed by peer
    mock_get_analysis.side_effect = [
        {
            "$id": "analysis_conc_1",
            "user_id": "user_test_123",
            "resume_id": "res_1",
            "job_id": "job_1",
            "status": "processing",
        },
        {
            "$id": "analysis_conc_1",
            "user_id": "user_test_123",
            "resume_id": "res_1",
            "job_id": "job_1",
            "status": "completed",
        },
    ]
    mock_get_resume.return_value = {"$id": "res_1", "storage_file_id": "file_1"}
    mock_get_job.return_value = {"$id": "job_1"}
    mock_get_reqs.return_value = []
    mock_download_pdf.return_value = b"%PDF"
    mock_extract_pdf.return_value = ExtractionResult(
        status=ExtractionStatus.SUCCESS,
        page_count=1,
        full_text="Valid resume content for extraction.",
        char_count=35,
    )

    context = MockContext(
        body={"analysisId": "analysis_conc_1", "resumeId": "res_1", "jobId": "job_1"}
    )
    response = main(context)

    assert response["status"] == 200
    assert response["data"]["status"] == "completed"
    assert response["data"]["analysisId"] == "analysis_conc_1"
    mock_ai.assert_not_called()
    mock_create_analysis.assert_not_called()


@patch("src.main.update_resume_extraction_status")
@patch("src.main.update_analysis_completed")
@patch("src.main.save_recommendations")
@patch("src.main.save_requirement_matches")
@patch("src.main.get_analysis")
@patch("src.main.analyze_cv_with_gemini")
@patch("src.main.create_analysis_record")
@patch("src.main.extract_pdf")
@patch("src.main.download_resume_pdf")
@patch("src.main.get_job_requirements")
@patch("src.main.get_job")
@patch("src.main.get_resume")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_concurrent_execution_completed_during_ai(
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_get_resume: MagicMock,
    mock_get_job: MagicMock,
    mock_get_reqs: MagicMock,
    mock_download_pdf: MagicMock,
    mock_extract_pdf: MagicMock,
    mock_create_analysis: MagicMock,
    mock_ai: MagicMock,
    mock_get_analysis: MagicMock,
    mock_save_matches: MagicMock,
    mock_save_recs: MagicMock,
    mock_update_completed: MagicMock,
    mock_update_resume: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity("user_test_123", "jwt_token")
    cfg = MagicMock()
    cfg.appwrite_endpoint = "https://endpoint/v1"
    cfg.appwrite_project_id = "project_1"
    cfg.appwrite_api_key = "key_secret"
    cfg.gemini_api_key = "gemini_secret"
    cfg.gemini_model = "gemini-3.8-flash"
    cfg.fallback_models = ("gemini-3.8-flash",)
    cfg.database_id = "cvmatch"
    cfg.resumes_bucket_id = "resumes"
    cfg.scoring_version = "1.0"
    mock_load_cfg.return_value = cfg

    # 1st call (Check 1): processing; 2nd call (Check 2 pre-AI): processing; 3rd call (Check 3 pre-persist): completed!
    mock_get_analysis.side_effect = [
        {
            "$id": "analysis_conc_2",
            "user_id": "user_test_123",
            "resume_id": "res_1",
            "job_id": "job_1",
            "status": "processing",
        },
        {
            "$id": "analysis_conc_2",
            "user_id": "user_test_123",
            "resume_id": "res_1",
            "job_id": "job_1",
            "status": "processing",
        },
        {
            "$id": "analysis_conc_2",
            "user_id": "user_test_123",
            "resume_id": "res_1",
            "job_id": "job_1",
            "status": "completed",
        },
    ]
    mock_get_resume.return_value = {"$id": "res_1", "storage_file_id": "file_1"}
    mock_get_job.return_value = {"$id": "job_1"}
    mock_get_reqs.return_value = []
    mock_download_pdf.return_value = b"%PDF"
    mock_extract_pdf.return_value = ExtractionResult(
        status=ExtractionStatus.SUCCESS,
        page_count=1,
        full_text="Valid resume content for extraction.",
        char_count=35,
    )
    mock_ai.return_value = (SAMPLE_AI_OUTPUT, "gemini-3.8-flash")

    context = MockContext(
        body={"analysisId": "analysis_conc_2", "resumeId": "res_1", "jobId": "job_1"}
    )
    response = main(context)

    assert response["status"] == 200
    assert response["data"]["status"] == "completed"
    assert response["data"]["analysisId"] == "analysis_conc_2"
    mock_save_matches.assert_not_called()
    mock_save_recs.assert_not_called()
    mock_update_completed.assert_not_called()
    mock_update_resume.assert_not_called()


@patch("src.main.update_resume_extraction_status")
@patch("src.main.update_analysis_completed")
@patch("src.main.save_recommendations")
@patch("src.main.save_requirement_matches")
@patch("src.main.get_analysis")
@patch("src.main.analyze_cv_with_gemini")
@patch("src.main.create_analysis_record")
@patch("src.main.extract_pdf")
@patch("src.main.download_resume_pdf")
@patch("src.main.get_job_requirements")
@patch("src.main.get_job")
@patch("src.main.get_resume")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_concurrent_execution_failed_during_ai(
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_get_resume: MagicMock,
    mock_get_job: MagicMock,
    mock_get_reqs: MagicMock,
    mock_download_pdf: MagicMock,
    mock_extract_pdf: MagicMock,
    mock_create_analysis: MagicMock,
    mock_ai: MagicMock,
    mock_get_analysis: MagicMock,
    mock_save_matches: MagicMock,
    mock_save_recs: MagicMock,
    mock_update_completed: MagicMock,
    mock_update_resume: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity("user_test_123", "jwt_token")
    cfg = MagicMock()
    cfg.appwrite_endpoint = "https://endpoint/v1"
    cfg.appwrite_project_id = "project_1"
    cfg.appwrite_api_key = "key_secret"
    cfg.gemini_api_key = "gemini_secret"
    cfg.gemini_model = "gemini-3.8-flash"
    cfg.fallback_models = ("gemini-3.8-flash",)
    cfg.database_id = "cvmatch"
    cfg.resumes_bucket_id = "resumes"
    cfg.scoring_version = "1.0"
    mock_load_cfg.return_value = cfg

    # 1st call: processing; 2nd call: processing; 3rd call: failed with AI_RATE_LIMIT
    mock_get_analysis.side_effect = [
        {
            "$id": "analysis_conc_3",
            "user_id": "user_test_123",
            "resume_id": "res_1",
            "job_id": "job_1",
            "status": "processing",
        },
        {
            "$id": "analysis_conc_3",
            "user_id": "user_test_123",
            "resume_id": "res_1",
            "job_id": "job_1",
            "status": "processing",
        },
        {
            "$id": "analysis_conc_3",
            "user_id": "user_test_123",
            "resume_id": "res_1",
            "job_id": "job_1",
            "status": "failed",
            "error_code": "AI_RATE_LIMIT",
        },
    ]
    mock_get_resume.return_value = {"$id": "res_1", "storage_file_id": "file_1"}
    mock_get_job.return_value = {"$id": "job_1"}
    mock_get_reqs.return_value = []
    mock_download_pdf.return_value = b"%PDF"
    mock_extract_pdf.return_value = ExtractionResult(
        status=ExtractionStatus.SUCCESS,
        page_count=1,
        full_text="Valid resume content for extraction.",
        char_count=35,
    )
    mock_ai.return_value = (SAMPLE_AI_OUTPUT, "gemini-3.8-flash")

    context = MockContext(
        body={"analysisId": "analysis_conc_3", "resumeId": "res_1", "jobId": "job_1"}
    )
    response = main(context)

    assert response["status"] == 200
    assert response["data"]["status"] == "failed"
    assert response["data"]["error"] == "AI_RATE_LIMIT"
    mock_save_matches.assert_not_called()
    mock_save_recs.assert_not_called()
    mock_update_completed.assert_not_called()


@patch("src.main.update_analysis_failed")
@patch("src.main.analyze_cv_with_gemini")
@patch("src.main.download_resume_pdf")
@patch("src.main.get_analysis")
@patch("src.main.verify_caller_identity")
@patch("src.main.load_config")
def test_main_quota_exceeded_marks_precreated_failed_and_skips_gemini(
    mock_load_cfg: MagicMock,
    mock_verify_auth: MagicMock,
    mock_get_analysis: MagicMock,
    mock_download_pdf: MagicMock,
    mock_ai: MagicMock,
    mock_update_failed: MagicMock,
    _default_quota_pass: MagicMock,
) -> None:
    mock_verify_auth.return_value = CallerIdentity("user_test_123", "jwt_token")
    cfg = MagicMock()
    cfg.appwrite_endpoint = "https://endpoint/v1"
    cfg.appwrite_project_id = "project_1"
    cfg.appwrite_api_key = "key_secret"
    cfg.gemini_api_key = "gemini_secret"
    cfg.gemini_model = "gemini-3.8-flash"
    cfg.database_id = "cvmatch"
    cfg.resumes_bucket_id = "resumes"
    cfg.scoring_version = "1.0"
    cfg.analysis_quota_hourly = 10
    cfg.analysis_quota_daily = 30
    mock_load_cfg.return_value = cfg

    mock_get_analysis.return_value = {
        "$id": "analysis_quota_1",
        "user_id": "user_test_123",
        "resume_id": "res_1",
        "job_id": "job_1",
        "status": "processing",
    }
    _default_quota_pass.side_effect = QuotaExceededError(
        "Hourly analysis limit (10 per hour) reached. Please try again later."
    )

    context = MockContext(
        body={"analysisId": "analysis_quota_1", "resumeId": "res_1", "jobId": "job_1"}
    )
    response = main(context)

    assert response["status"] == 429
    assert response["data"]["error"] == "QUOTA_EXCEEDED"
    mock_download_pdf.assert_not_called()
    mock_ai.assert_not_called()
    mock_update_failed.assert_called_once()
    assert mock_update_failed.call_args[0][4] == "QUOTA_EXCEEDED"
