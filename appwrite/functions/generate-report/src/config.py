"""Configuration loader and validator for generate-report Appwrite Function."""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass


@dataclass(frozen=True)
class ReportConfig:
    """Immutable runtime configuration for generate-report."""

    appwrite_api_key: str
    appwrite_endpoint: str
    appwrite_project_id: str
    database_id: str
    reports_bucket_id: str


def load_config(env: Mapping[str, str] | None = None) -> ReportConfig:
    """Load and validate environment variables for generate-report."""
    source = os.environ if env is None else env
    missing: list[str] = []

    appwrite_api_key = source.get("APPWRITE_API_KEY", "").strip()
    if not appwrite_api_key:
        missing.append("APPWRITE_API_KEY")

    endpoint = (
        source.get("APPWRITE_FUNCTION_API_ENDPOINT", "").strip()
        or source.get("APPWRITE_FUNCTION_ENDPOINT", "").strip()
        or source.get("APPWRITE_ENDPOINT", "").strip()
    )
    if not endpoint:
        missing.append("APPWRITE_FUNCTION_API_ENDPOINT")

    project_id = (
        source.get("APPWRITE_FUNCTION_PROJECT_ID", "").strip()
        or source.get("APPWRITE_PROJECT_ID", "").strip()
    )
    if not project_id:
        missing.append("APPWRITE_FUNCTION_PROJECT_ID")

    database_id = source.get("APPWRITE_DATABASE_ID", "cvmatch").strip() or "cvmatch"

    reports_bucket_id = source.get("APPWRITE_REPORTS_BUCKET_ID", "").strip()
    if not reports_bucket_id:
        missing.append("APPWRITE_REPORTS_BUCKET_ID")

    if missing:
        raise RuntimeError(
            "Missing required environment variables for generate-report: "
            f"{', '.join(sorted(missing))}"
        )

    return ReportConfig(
        appwrite_api_key=appwrite_api_key,
        appwrite_endpoint=endpoint,
        appwrite_project_id=project_id,
        database_id=database_id,
        reports_bucket_id=reports_bucket_id,
    )
