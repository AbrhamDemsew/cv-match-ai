"""Unit tests for config module."""

import pytest
from src.config import Config, load_config


def test_load_config_valid() -> None:
    env = {
        "GEMINI_API_KEY": "test-gemini-key",
        "GEMINI_MODEL": "gemini-3.8-flash",
        "APPWRITE_API_KEY": "test-appwrite-key",
        "APPWRITE_FUNCTION_API_ENDPOINT": "https://fra.cloud.appwrite.io/v1",
        "APPWRITE_FUNCTION_PROJECT_ID": "test-project-id",
        "APPWRITE_DATABASE_ID": "custom-db",
        "APPWRITE_RESUMES_BUCKET_ID": "custom-resumes",
    }
    cfg = load_config(env)
    assert isinstance(cfg, Config)
    assert cfg.gemini_api_key == "test-gemini-key"
    assert cfg.gemini_model == "gemini-3.8-flash"
    assert cfg.appwrite_api_key == "test-appwrite-key"
    assert cfg.appwrite_endpoint == "https://fra.cloud.appwrite.io/v1"
    assert cfg.appwrite_project_id == "test-project-id"
    assert cfg.database_id == "custom-db"
    assert cfg.resumes_bucket_id == "custom-resumes"
    assert cfg.scoring_version == "1.0"


def test_load_config_defaults() -> None:
    env = {
        "GEMINI_API_KEY": "test-gemini-key",
        "APPWRITE_API_KEY": "test-appwrite-key",
        "APPWRITE_FUNCTION_API_ENDPOINT": "https://fra.cloud.appwrite.io/v1",
        "APPWRITE_FUNCTION_PROJECT_ID": "test-project-id",
    }
    cfg = load_config(env)
    assert cfg.gemini_model == "gemini-3.8-flash"
    assert cfg.database_id == "cvmatch"
    assert cfg.resumes_bucket_id == "resumes"
    assert cfg.scoring_version == "1.0"
    assert cfg.fallback_models == ("gemini-3.8-flash", "gemini-3.1-flash-lite")
    assert cfg.enable_pro_fallback is False
    assert cfg.analysis_quota_hourly == 10
    assert cfg.analysis_quota_daily == 30


def test_load_config_fallback_models_custom() -> None:
    env = {
        "GEMINI_API_KEY": "test-gemini-key",
        "APPWRITE_API_KEY": "test-appwrite-key",
        "APPWRITE_FUNCTION_API_ENDPOINT": "https://fra.cloud.appwrite.io/v1",
        "APPWRITE_FUNCTION_PROJECT_ID": "test-project-id",
        "GEMINI_MODEL": "custom-primary",
        "GEMINI_FALLBACK_MODELS": "custom-primary, models/gemini-3.1-flash-lite, extra-model, extra-model",
    }
    cfg = load_config(env)
    assert cfg.gemini_model == "custom-primary"
    # Deduplicated, normalized (models/ stripped), order preserved
    assert cfg.fallback_models == (
        "custom-primary",
        "gemini-3.1-flash-lite",
        "extra-model",
    )
    assert cfg.enable_pro_fallback is False
    assert cfg.analysis_quota_hourly == 10
    assert cfg.analysis_quota_daily == 30


def test_load_config_pro_fallback_disabled_by_default() -> None:
    env = {
        "GEMINI_API_KEY": "test-gemini-key",
        "APPWRITE_API_KEY": "test-appwrite-key",
        "APPWRITE_FUNCTION_API_ENDPOINT": "https://fra.cloud.appwrite.io/v1",
        "APPWRITE_FUNCTION_PROJECT_ID": "test-project-id",
        # Even if someone attempts to pass pro-preview in fallback models, without pro toggle it is filtered out
        "GEMINI_FALLBACK_MODELS": "gemini-3.8-flash, gemini-3.1-pro-preview, gemini-3.1-flash-lite",
        "GEMINI_ENABLE_PRO_FALLBACK": "false",
    }
    cfg = load_config(env)
    assert cfg.enable_pro_fallback is False
    assert cfg.analysis_quota_hourly == 10
    assert cfg.analysis_quota_daily == 30
    assert "gemini-3.1-pro-preview" not in cfg.fallback_models
    assert cfg.fallback_models == ("gemini-3.8-flash", "gemini-3.1-flash-lite")


def test_load_config_pro_fallback_enabled() -> None:
    env = {
        "GEMINI_API_KEY": "test-gemini-key",
        "APPWRITE_API_KEY": "test-appwrite-key",
        "APPWRITE_FUNCTION_API_ENDPOINT": "https://fra.cloud.appwrite.io/v1",
        "APPWRITE_FUNCTION_PROJECT_ID": "test-project-id",
        "GEMINI_ENABLE_PRO_FALLBACK": "true",
    }
    cfg = load_config(env)
    assert cfg.enable_pro_fallback is True
    assert cfg.fallback_models == (
        "gemini-3.8-flash",
        "gemini-3.1-flash-lite",
        "gemini-3.1-pro-preview",
    )


def test_load_config_missing_required() -> None:
    env = {}
    with pytest.raises(RuntimeError) as exc_info:
        load_config(env)
    msg = str(exc_info.value)
    assert "GEMINI_API_KEY" in msg
    assert "APPWRITE_API_KEY" in msg
    assert "APPWRITE_FUNCTION_API_ENDPOINT" in msg
    assert "APPWRITE_FUNCTION_PROJECT_ID" in msg


def test_load_config_empty_strings_treated_as_missing() -> None:
    env = {
        "GEMINI_API_KEY": "   ",
        "APPWRITE_API_KEY": "",
        "APPWRITE_FUNCTION_API_ENDPOINT": "",
        "APPWRITE_FUNCTION_PROJECT_ID": "   ",
    }
    with pytest.raises(RuntimeError) as exc_info:
        load_config(env)
    msg = str(exc_info.value)
    assert "GEMINI_API_KEY" in msg
    assert "APPWRITE_API_KEY" in msg


def test_load_config_endpoint_and_project_fallbacks() -> None:
    env = {
        "GEMINI_API_KEY": "key",
        "APPWRITE_API_KEY": "appwrite-key",
        "APPWRITE_FUNCTION_ENDPOINT": "https://fallback.cloud.appwrite.io/v1",
        "APPWRITE_PROJECT_ID": "fallback-project",
    }
    cfg = load_config(env)
    assert cfg.appwrite_endpoint == "https://fallback.cloud.appwrite.io/v1"
    assert cfg.appwrite_project_id == "fallback-project"


def test_load_config_quota_overrides_and_validation() -> None:
    env = {
        "GEMINI_API_KEY": "key",
        "APPWRITE_API_KEY": "appwrite-key",
        "APPWRITE_FUNCTION_API_ENDPOINT": "https://endpoint/v1",
        "APPWRITE_FUNCTION_PROJECT_ID": "proj_1",
        "ANALYSIS_QUOTA_HOURLY": "5",
        "ANALYSIS_QUOTA_DAILY": "20",
    }
    cfg = load_config(env)
    assert cfg.analysis_quota_hourly == 5
    assert cfg.analysis_quota_daily == 20

    with pytest.raises(RuntimeError):
        load_config({**env, "ANALYSIS_QUOTA_HOURLY": "0"})
    with pytest.raises(RuntimeError):
        load_config({**env, "ANALYSIS_QUOTA_DAILY": "abc"})
