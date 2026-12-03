"""CVMatch AI shared Python core — PDF extraction and report generation."""

from __future__ import annotations

import importlib
from typing import Any

__version__ = "0.1.0"

_LAZY_EXPORTS: dict[str, tuple[str, str]] = {
    "CVMatchCoreError": ("cvmatch_core.exceptions", "CVMatchCoreError"),
    "ExtractionResult": ("cvmatch_core.models.extraction", "ExtractionResult"),
    "ExtractionStatus": ("cvmatch_core.models.extraction", "ExtractionStatus"),
    "PageResult": ("cvmatch_core.models.extraction", "PageResult"),
    "PDFReportInput": ("cvmatch_core.models.report", "PDFReportInput"),
    "ReportCategoryScore": ("cvmatch_core.models.report", "ReportCategoryScore"),
    "ReportRecommendation": ("cvmatch_core.models.report", "ReportRecommendation"),
    "ReportRequirementMatch": (
        "cvmatch_core.models.report",
        "ReportRequirementMatch",
    ),
    "build_category_breakdown_from_persisted": (
        "cvmatch_core.reports",
        "build_category_breakdown_from_persisted",
    ),
    "generate_report_pdf": ("cvmatch_core.reports", "generate_report_pdf"),
    # Lazily loaded so environments without PyMuPDF (e.g. generate-report) can
    # import cvmatch_core and cvmatch_core.reports without requiring fitz/pymupdf.
    "extract_pdf": ("cvmatch_core.pdf", "extract_pdf"),
    "normalize_text": ("cvmatch_core.pdf", "normalize_text"),
    "validate_pdf_bytes": ("cvmatch_core.pdf", "validate_pdf_bytes"),
}

__all__ = ["__version__", *_LAZY_EXPORTS.keys()]


def __getattr__(name: str) -> Any:
    target = _LAZY_EXPORTS.get(name)
    if target is None:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    module_name, attr_name = target
    module = importlib.import_module(module_name)
    value = getattr(module, attr_name)
    globals()[name] = value
    return value
