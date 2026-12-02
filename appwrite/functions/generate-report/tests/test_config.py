"""Unit tests for generate-report configuration loading."""

from __future__ import annotations

import pytest

from src.config import ReportConfig, load_config


def test_load_config_valid() -> None:
    env = {
        "APPWRITE_API_KEY": "server-key",
        "APPWRITE_FUNCTION_API_ENDPOINT": "https://fra.cloud.appwrite.io/v1",
        "APPWRITE_FUNCTION_PROJECT_ID": "proj-1",
        "APPWRITE_DATABASE_ID": "cvmatch",
        "APPWRITE_REPORTS_BUCKET_ID": "bucket-reports",
    }
    cfg = load_config(env)
    assert isinstance(cfg, ReportConfig)
    assert cfg.appwrite_api_key == "server-key"
    assert cfg.database_id == "cvmatch"
    assert cfg.reports_bucket_id == "bucket-reports"


def test_load_config_requires_reports_bucket_and_credentials() -> None:
    with pytest.raises(RuntimeError) as exc_info:
        load_config({})
    msg = str(exc_info.value)
    assert "APPWRITE_API_KEY" in msg
    assert "APPWRITE_FUNCTION_API_ENDPOINT" in msg
    assert "APPWRITE_FUNCTION_PROJECT_ID" in msg
    assert "APPWRITE_REPORTS_BUCKET_ID" in msg
