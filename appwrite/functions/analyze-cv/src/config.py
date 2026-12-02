"""
Configuration loader and validator for analyze-cv Appwrite Function.

Reads and validates environment variables at startup.
"""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass

DEFAULT_PRIMARY_MODEL: str = "gemini-3.8-flash"
DEFAULT_SECONDARY_MODEL: str = "gemini-3.1-flash-lite"
PRO_FALLBACK_MODEL: str = "gemini-3.1-pro-preview"
DEFAULT_QUOTA_HOURLY: int = 10
DEFAULT_QUOTA_DAILY: int = 30


def normalize_model_id(model_id: str) -> str:
    """Normalize model identifier by stripping whitespace and redundant prefixes."""
    return model_id.strip().removeprefix("models/")


def parse_bool(value: str | None) -> bool:
    """Parse boolean environment variable flag."""
    if not value:
        return False
    return value.strip().lower() in ("true", "1", "yes", "on")


def parse_positive_int(raw: str | None, default: int, name: str) -> int:
    """Parse a positive integer configuration setting or return default if unset."""
    if raw is None or not raw.strip():
        return default
    try:
        parsed = int(raw.strip())
    except ValueError as exc:
        raise RuntimeError(f"{name} must be a positive integer.") from exc
    if parsed <= 0:
        raise RuntimeError(f"{name} must be a positive integer greater than 0.")
    return parsed


def parse_fallback_models(
    raw_models: str | None,
    primary_model: str,
    enable_pro_fallback: bool = False,
) -> tuple[str, ...]:
    """
    Parse, validate, and normalize ordered fallback models list.

    - Primary model is always the first entry.
    - Default fallback is 'gemini-3.1-flash-lite'.
    - 'gemini-3.1-pro-preview' is included only if enable_pro_fallback is True.
    - Duplicates are removed while preserving insertion order.
    """
    normalized_primary = normalize_model_id(primary_model) or DEFAULT_PRIMARY_MODEL

    candidates: list[str] = [normalized_primary]

    if raw_models:
        for item in raw_models.split(","):
            norm = normalize_model_id(item)
            if norm and norm not in candidates:
                candidates.append(norm)
    else:
        # Default fallback priority
        if DEFAULT_SECONDARY_MODEL not in candidates:
            candidates.append(DEFAULT_SECONDARY_MODEL)

    if enable_pro_fallback:
        if PRO_FALLBACK_MODEL not in candidates:
            candidates.append(PRO_FALLBACK_MODEL)
    else:
        # Guarantee Pro model cannot be included unless explicitly enabled
        candidates = [m for m in candidates if m != PRO_FALLBACK_MODEL]

    return tuple(candidates)


@dataclass(frozen=True)
class Config:
    """Immutable runtime configuration."""

    gemini_api_key: str
    gemini_model: str
    appwrite_api_key: str
    appwrite_endpoint: str
    appwrite_project_id: str
    database_id: str
    resumes_bucket_id: str
    scoring_version: str = "1.0"
    fallback_models: tuple[str, ...] = (DEFAULT_PRIMARY_MODEL, DEFAULT_SECONDARY_MODEL)
    enable_pro_fallback: bool = False
    analysis_quota_hourly: int = DEFAULT_QUOTA_HOURLY
    analysis_quota_daily: int = DEFAULT_QUOTA_DAILY


def load_config(env: Mapping[str, str] | None = None) -> Config:
    """
    Load and validate environment configuration.

    Args:
        env: Optional mapping of environment variables. Defaults to os.environ.

    Returns:
        Validated immutable Config instance.

    Raises:
        RuntimeError: If any required environment variable is missing or blank.
    """
    source = os.environ if env is None else env

    missing: list[str] = []

    gemini_api_key = source.get("GEMINI_API_KEY", "").strip()
    if not gemini_api_key:
        missing.append("GEMINI_API_KEY")

    gemini_model = normalize_model_id(source.get("GEMINI_MODEL", "").strip())
    if not gemini_model:
        gemini_model = DEFAULT_PRIMARY_MODEL

    enable_pro_fallback = parse_bool(source.get("GEMINI_ENABLE_PRO_FALLBACK"))
    raw_fallback_models = source.get("GEMINI_FALLBACK_MODELS")
    fallback_models = parse_fallback_models(
        raw_fallback_models,
        primary_model=gemini_model,
        enable_pro_fallback=enable_pro_fallback,
    )

    appwrite_api_key = source.get("APPWRITE_API_KEY", "").strip()
    if not appwrite_api_key:
        missing.append("APPWRITE_API_KEY")

    # Appwrite runtime provides APPWRITE_FUNCTION_API_ENDPOINT or APPWRITE_FUNCTION_ENDPOINT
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
    resumes_bucket_id = (
        source.get("APPWRITE_RESUMES_BUCKET_ID", "resumes").strip() or "resumes"
    )
    analysis_quota_hourly = parse_positive_int(
        source.get("ANALYSIS_QUOTA_HOURLY"),
        DEFAULT_QUOTA_HOURLY,
        "ANALYSIS_QUOTA_HOURLY",
    )
    analysis_quota_daily = parse_positive_int(
        source.get("ANALYSIS_QUOTA_DAILY"),
        DEFAULT_QUOTA_DAILY,
        "ANALYSIS_QUOTA_DAILY",
    )

    if missing:
        raise RuntimeError(
            f"Missing required environment variables for analyze-cv: {', '.join(sorted(missing))}"
        )

    return Config(
        gemini_api_key=gemini_api_key,
        gemini_model=gemini_model,
        appwrite_api_key=appwrite_api_key,
        appwrite_endpoint=endpoint,
        appwrite_project_id=project_id,
        database_id=database_id,
        resumes_bucket_id=resumes_bucket_id,
        scoring_version="1.0",
        fallback_models=fallback_models,
        enable_pro_fallback=enable_pro_fallback,
        analysis_quota_hourly=analysis_quota_hourly,
        analysis_quota_daily=analysis_quota_daily,
    )
