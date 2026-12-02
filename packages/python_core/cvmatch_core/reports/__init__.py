"""PDF compatibility report generation and breakdown utilities."""

from cvmatch_core.reports.breakdown import (
    CATEGORY_ALIASES,
    CATEGORY_DISPLAY_NAMES,
    DEFAULT_CATEGORY_WEIGHTS,
    MATCH_STATUS_SCORES,
    build_category_breakdown_from_persisted,
    normalize_match_score,
    resolve_category,
)
from cvmatch_core.reports.pdf_report import generate_report_pdf

__all__ = [
    "CATEGORY_ALIASES",
    "CATEGORY_DISPLAY_NAMES",
    "DEFAULT_CATEGORY_WEIGHTS",
    "MATCH_STATUS_SCORES",
    "build_category_breakdown_from_persisted",
    "generate_report_pdf",
    "normalize_match_score",
    "resolve_category",
]
