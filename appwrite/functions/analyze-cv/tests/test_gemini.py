"""Unit tests for Gemini client module with bounded model fallback (fully mocked)."""

from unittest.mock import MagicMock, patch

import pytest
from google.genai.errors import APIError
from src.exceptions import (
    AIProviderError,
    AIRateLimitError,
    AnalysisValidationError,
)
from src.gemini import (
    DEFAULT_TIMEOUT_MS,
    analyze_cv_with_gemini,
    build_analysis_prompt,
)
from src.schemas import GeminiAnalysisOutput

SAMPLE_VALID_RESPONSE = """{
  "cv_profile": {
    "professional_summary": "Seasoned Python Engineer.",
    "skills": [{"name": "Python", "evidence": "5 years", "section": "Skills", "page": 1}],
    "work_experience": [{"title": "Software Dev", "company": "Co", "responsibilities": [], "achievements": []}],
    "education": [{"degree": "B.Sc.", "institution": "Univ"}],
    "certifications": ["AWS Certified"],
    "projects": [{"name": "App", "technologies": ["Python"]}]
  },
  "requirement_matches": [
    {
      "requirement_id": "req_1",
      "status": "matched",
      "match_score": 1.0,
      "evidence": "5 years Python",
      "source_section": "Skills",
      "source_page": 1,
      "explanation": "Demonstrates required experience"
    }
  ],
  "strengths": ["Strong Python skills"],
  "improvement_areas": ["Could detail cloud projects"],
  "recommendations": [
    {
      "category": "skills",
      "priority": 1,
      "title": "Add Cloud Evidence",
      "description": "Elaborate on AWS usage."
    }
  ],
  "ats_signals": {
    "contact_section_present": true,
    "date_format_consistent": true,
    "has_standard_section_headings": true,
    "complex_layout_detected": false,
    "keyword_alignment_score": 0.9
  }
}"""


def _make_mock_response(
    text: str = SAMPLE_VALID_RESPONSE, finish_reason: str | None = None
) -> MagicMock:
    resp = MagicMock()
    resp.text = text
    if finish_reason:
        candidate = MagicMock()
        candidate.finish_reason = finish_reason
        resp.candidates = [candidate]
    else:
        resp.candidates = []
    return resp


def test_build_analysis_prompt() -> None:
    prompt = build_analysis_prompt(
        cv_text="John Doe Python Developer",
        job_title="Senior Python Dev",
        job_description="We need Python",
        job_responsibilities="Build APIs",
        requirements=[
            {"$id": "req_1", "description": "Python 3+", "category": "required_skill"}
        ],
    )
    assert "Senior Python Dev" in prompt
    assert "John Doe Python Developer" in prompt
    assert "req_1" in prompt
    assert "DATA ONLY" in prompt


# 1. Primary model succeeds
def test_primary_model_succeeds() -> None:
    mock_client = MagicMock()
    mock_client.models.generate_content.return_value = _make_mock_response()

    output, used_model = analyze_cv_with_gemini(
        cv_text="John Doe",
        job_title="Python Dev",
        job_description="Desc",
        job_responsibilities="Resp",
        requirements=[{"$id": "req_1"}],
        api_key="test-key",
        client=mock_client,
        model_id="gemini-3.8-flash",
        fallback_models=["gemini-3.1-flash-lite"],
        backoff_delay_sec=0,
    )

    assert isinstance(output, GeminiAnalysisOutput)
    assert used_model == "gemini-3.8-flash"
    assert output.cv_profile.professional_summary == "Seasoned Python Engineer."
    assert mock_client.models.generate_content.call_count == 1
    call_kwargs = mock_client.models.generate_content.call_args.kwargs
    assert call_kwargs["model"] == "gemini-3.8-flash"


# 2. Primary returns 503 and secondary succeeds
def test_primary_returns_503_and_secondary_succeeds() -> None:
    mock_client = MagicMock()
    err_503 = APIError(
        503, {"error": {"message": "The service is temporarily unavailable"}}
    )
    mock_response = _make_mock_response()

    # Primary fails initial + 1 retry, then fallback to secondary succeeds
    mock_client.models.generate_content.side_effect = [err_503, err_503, mock_response]

    output, used_model = analyze_cv_with_gemini(
        cv_text="John Doe",
        job_title="Dev",
        job_description="Desc",
        job_responsibilities="Resp",
        requirements=[],
        api_key="test-key",
        client=mock_client,
        model_id="gemini-3.8-flash",
        fallback_models=["gemini-3.1-flash-lite"],
        max_retries=1,
        backoff_delay_sec=0,
    )

    assert isinstance(output, GeminiAnalysisOutput)
    assert used_model == "gemini-3.1-flash-lite"
    assert mock_client.models.generate_content.call_count == 3
    # First two calls on primary, third call on secondary
    calls = mock_client.models.generate_content.call_args_list
    assert calls[0].kwargs["model"] == "gemini-3.8-flash"
    assert calls[1].kwargs["model"] == "gemini-3.8-flash"
    assert calls[2].kwargs["model"] == "gemini-3.1-flash-lite"


# 3. Primary returns eligible 429 and secondary succeeds
def test_primary_returns_eligible_429_and_secondary_succeeds() -> None:
    mock_client = MagicMock()
    err_429 = APIError(
        429,
        {
            "error": {
                "message": "Resource has been exhausted (quota exceeded for model gemini-3.8-flash)."
            }
        },
    )
    mock_response = _make_mock_response()

    # Model-specific 429 skips same-model retry and immediately tries secondary model
    mock_client.models.generate_content.side_effect = [err_429, mock_response]

    output, used_model = analyze_cv_with_gemini(
        cv_text="John Doe",
        job_title="Dev",
        job_description="Desc",
        job_responsibilities="Resp",
        requirements=[],
        api_key="test-key",
        client=mock_client,
        model_id="gemini-3.8-flash",
        fallback_models=["gemini-3.1-flash-lite"],
        backoff_delay_sec=0,
    )

    assert isinstance(output, GeminiAnalysisOutput)
    assert used_model == "gemini-3.1-flash-lite"
    assert mock_client.models.generate_content.call_count == 2
    calls = mock_client.models.generate_content.call_args_list
    assert calls[0].kwargs["model"] == "gemini-3.8-flash"
    assert calls[1].kwargs["model"] == "gemini-3.1-flash-lite"


# 4. Project-wide quota exhaustion stops fallback
def test_project_wide_quota_exhaustion_stops_fallback() -> None:
    mock_client = MagicMock()
    project_err = APIError(
        429,
        {
            "error": {
                "message": "Quota exceeded for project 987654321: GenerateContentRequestsPerDay limit reached."
            }
        },
    )
    mock_client.models.generate_content.side_effect = project_err

    with pytest.raises(AIRateLimitError) as exc_info:
        analyze_cv_with_gemini(
            cv_text="John Doe",
            job_title="Dev",
            job_description="Desc",
            job_responsibilities="Resp",
            requirements=[],
            api_key="test-key",
            client=mock_client,
            model_id="gemini-3.8-flash",
            fallback_models=["gemini-3.1-flash-lite", "gemini-3.1-pro-preview"],
            backoff_delay_sec=0,
        )

    assert "Project-wide Gemini API quota exhausted" in str(exc_info.value)
    # Secondary and tertiary models must NOT be called
    assert mock_client.models.generate_content.call_count == 1


# 5. Permanent 400 error stops fallback
def test_permanent_400_error_stops_fallback() -> None:
    mock_client = MagicMock()
    err_400 = APIError(
        400, {"error": {"message": "INVALID_ARGUMENT: Schema definition unsupported"}}
    )
    mock_client.models.generate_content.side_effect = err_400

    with pytest.raises(AIProviderError) as exc_info:
        analyze_cv_with_gemini(
            cv_text="John Doe",
            job_title="Dev",
            job_description="Desc",
            job_responsibilities="Resp",
            requirements=[],
            api_key="test-key",
            client=mock_client,
            model_id="gemini-3.8-flash",
            fallback_models=["gemini-3.1-flash-lite"],
            backoff_delay_sec=0,
        )

    assert "Gemini API error" in str(exc_info.value)
    assert mock_client.models.generate_content.call_count == 1


# 6. Invalid API key stops fallback
def test_invalid_api_key_stops_fallback() -> None:
    mock_client = MagicMock()
    err_401 = APIError(401, {"error": {"message": "UNAUTHENTICATED: API_KEY_INVALID"}})
    mock_client.models.generate_content.side_effect = err_401

    with pytest.raises(AIProviderError) as exc_info:
        analyze_cv_with_gemini(
            cv_text="John Doe",
            job_title="Dev",
            job_description="Desc",
            job_responsibilities="Resp",
            requirements=[],
            api_key="test-key",
            client=mock_client,
            model_id="gemini-3.8-flash",
            fallback_models=["gemini-3.1-flash-lite"],
            backoff_delay_sec=0,
        )

    assert "Gemini API error" in str(exc_info.value)
    assert mock_client.models.generate_content.call_count == 1


# 7. Network timeout follows the bounded retry policy
def test_network_timeout_follows_bounded_retry_policy() -> None:
    mock_client = MagicMock()
    timeout_err = TimeoutError("Connection to API gateway timed out after 60s")
    mock_response = _make_mock_response()

    # Primary: 1 initial attempt + 1 retry = 2 attempts, then fallback to secondary succeeds
    mock_client.models.generate_content.side_effect = [
        timeout_err,
        timeout_err,
        mock_response,
    ]

    output, used_model = analyze_cv_with_gemini(
        cv_text="John Doe",
        job_title="Dev",
        job_description="Desc",
        job_responsibilities="Resp",
        requirements=[],
        api_key="test-key",
        client=mock_client,
        model_id="gemini-3.8-flash",
        fallback_models=["gemini-3.1-flash-lite"],
        max_retries=1,
        backoff_delay_sec=0,
    )

    assert isinstance(output, GeminiAnalysisOutput)
    assert used_model == "gemini-3.1-flash-lite"
    assert mock_client.models.generate_content.call_count == 3


# 8. All models fail
def test_all_models_fail() -> None:
    mock_client = MagicMock()
    err_503 = APIError(503, {"error": {"message": "Service Unavailable"}})

    # Primary: 2 calls, Secondary: 1 call -> all fail
    mock_client.models.generate_content.side_effect = [err_503, err_503, err_503]

    with pytest.raises(AIProviderError) as exc_info:
        analyze_cv_with_gemini(
            cv_text="John Doe",
            job_title="Dev",
            job_description="Desc",
            job_responsibilities="Resp",
            requirements=[],
            api_key="test-key",
            client=mock_client,
            model_id="gemini-3.8-flash",
            fallback_models=["gemini-3.1-flash-lite"],
            max_retries=1,
            backoff_delay_sec=0,
        )

    assert "AI analysis failed across all fallback models" in str(exc_info.value)
    assert mock_client.models.generate_content.call_count == 3


# 9. Pro fallback remains disabled by default
def test_pro_fallback_remains_disabled_by_default() -> None:
    mock_client = MagicMock()
    err_503 = APIError(503, {"error": {"message": "Service Unavailable"}})

    # When fallback_models does not include pro-preview, pro is not called
    mock_client.models.generate_content.side_effect = [err_503, err_503, err_503]

    with pytest.raises(AIProviderError):
        analyze_cv_with_gemini(
            cv_text="John Doe",
            job_title="Dev",
            job_description="Desc",
            job_responsibilities="Resp",
            requirements=[],
            api_key="test-key",
            client=mock_client,
            model_id="gemini-3.8-flash",
            fallback_models=["gemini-3.1-flash-lite"],
            max_retries=1,
            backoff_delay_sec=0,
        )

    models_called = [
        c.kwargs["model"] for c in mock_client.models.generate_content.call_args_list
    ]
    assert "gemini-3.1-pro-preview" not in models_called
    assert models_called == [
        "gemini-3.8-flash",
        "gemini-3.8-flash",
        "gemini-3.1-flash-lite",
    ]


# 10. Pro fallback is used only when explicitly enabled
def test_pro_fallback_is_used_only_when_explicitly_enabled() -> None:
    mock_client = MagicMock()
    err_503 = APIError(503, {"error": {"message": "Service Unavailable"}})
    mock_response = _make_mock_response()

    # Primary (2 calls) fails, Secondary (1 call) fails, Tertiary Pro Preview (1 call) succeeds!
    mock_client.models.generate_content.side_effect = [
        err_503,
        err_503,
        err_503,
        mock_response,
    ]

    output, used_model = analyze_cv_with_gemini(
        cv_text="John Doe",
        job_title="Dev",
        job_description="Desc",
        job_responsibilities="Resp",
        requirements=[],
        api_key="test-key",
        client=mock_client,
        model_id="gemini-3.8-flash",
        fallback_models=["gemini-3.1-flash-lite", "gemini-3.1-pro-preview"],
        max_retries=1,
        backoff_delay_sec=0,
    )

    assert isinstance(output, GeminiAnalysisOutput)
    assert used_model == "gemini-3.1-pro-preview"
    assert mock_client.models.generate_content.call_count == 4
    models_called = [
        c.kwargs["model"] for c in mock_client.models.generate_content.call_args_list
    ]
    assert models_called == [
        "gemini-3.8-flash",
        "gemini-3.8-flash",
        "gemini-3.1-flash-lite",
        "gemini-3.1-pro-preview",
    ]


# 11. Content safety rejection stops fallback
def test_content_safety_rejection_stops_fallback() -> None:
    mock_client = MagicMock()
    safety_resp = _make_mock_response(finish_reason="SAFETY")
    mock_client.models.generate_content.return_value = safety_resp

    with pytest.raises(AIProviderError) as exc_info:
        analyze_cv_with_gemini(
            cv_text="John Doe",
            job_title="Dev",
            job_description="Desc",
            job_responsibilities="Resp",
            requirements=[],
            api_key="test-key",
            client=mock_client,
            model_id="gemini-3.8-flash",
            fallback_models=["gemini-3.1-flash-lite"],
            backoff_delay_sec=0,
        )

    assert "safety" in str(exc_info.value).lower()
    assert mock_client.models.generate_content.call_count == 1


# 12. Existing structured output validation remains unchanged
def test_analyze_cv_with_gemini_invalid_json() -> None:
    mock_client = MagicMock()
    mock_client.models.generate_content.return_value = _make_mock_response(
        text="NOT JSON"
    )

    with pytest.raises(AnalysisValidationError):
        analyze_cv_with_gemini(
            cv_text="John Doe",
            job_title="Dev",
            job_description="Desc",
            job_responsibilities="Resp",
            requirements=[],
            api_key="test-key",
            client=mock_client,
            model_id="gemini-3.8-flash",
            fallback_models=["gemini-3.1-flash-lite"],
            backoff_delay_sec=0,
        )

    assert mock_client.models.generate_content.call_count == 1


def test_analyze_cv_with_gemini_empty_response() -> None:
    mock_client = MagicMock()
    mock_client.models.generate_content.return_value = _make_mock_response(text="")

    with pytest.raises(AnalysisValidationError):
        analyze_cv_with_gemini(
            cv_text="John Doe",
            job_title="Dev",
            job_description="Desc",
            job_responsibilities="Resp",
            requirements=[],
            api_key="test-key",
            client=mock_client,
            model_id="gemini-3.8-flash",
            fallback_models=["gemini-3.1-flash-lite"],
            backoff_delay_sec=0,
        )

    assert mock_client.models.generate_content.call_count == 1


def test_gemini_default_timeout_constant() -> None:
    """Verify that DEFAULT_TIMEOUT_MS is 60,000 ms (60 seconds)."""
    assert DEFAULT_TIMEOUT_MS == 60_000


def test_analyze_cv_with_gemini_passes_timeout_to_config() -> None:
    """Verify that generate_content receives config with explicit http_options timeout."""
    mock_client = MagicMock()
    mock_client.models.generate_content.return_value = _make_mock_response()

    # Test default timeout (60,000 ms)
    analyze_cv_with_gemini(
        cv_text="John Doe",
        job_title="Dev",
        job_description="Desc",
        job_responsibilities="Resp",
        requirements=[{"$id": "req_1"}],
        api_key="test-key",
        client=mock_client,
        backoff_delay_sec=0,
    )

    call_kwargs = mock_client.models.generate_content.call_args.kwargs
    config = call_kwargs["config"]
    assert config.http_options is not None
    assert config.http_options.timeout == 60_000

    # Test custom timeout (30,000 ms)
    analyze_cv_with_gemini(
        cv_text="John Doe",
        job_title="Dev",
        job_description="Desc",
        job_responsibilities="Resp",
        requirements=[{"$id": "req_1"}],
        api_key="test-key",
        client=mock_client,
        timeout_ms=30_000,
        backoff_delay_sec=0,
    )

    call_kwargs_custom = mock_client.models.generate_content.call_args.kwargs
    config_custom = call_kwargs_custom["config"]
    assert config_custom.http_options is not None
    assert config_custom.http_options.timeout == 30_000


def test_analyze_cv_with_gemini_instantiates_client_with_timeout() -> None:
    """Verify that when client is None, genai.Client is instantiated with http_options timeout."""
    with patch("src.gemini.genai.Client") as mock_client_cls:
        mock_instance = MagicMock()
        mock_instance.models.generate_content.return_value = _make_mock_response()
        mock_client_cls.return_value = mock_instance

        analyze_cv_with_gemini(
            cv_text="John Doe",
            job_title="Dev",
            job_description="Desc",
            job_responsibilities="Resp",
            requirements=[],
            api_key="test-key",
            timeout_ms=45_000,
            backoff_delay_sec=0,
        )

        mock_client_cls.assert_called_once()
        client_kwargs = mock_client_cls.call_args.kwargs
        assert client_kwargs["api_key"] == "test-key"
        assert client_kwargs["http_options"].timeout == 45_000
