"""Pydantic models for structured extraction and PDF report payloads."""

from cvmatch_core.models.extraction import (
    ExtractionResult,
    ExtractionStatus,
    PageResult,
)
from cvmatch_core.models.report import (
    PDFReportInput,
    ReportCategoryScore,
    ReportRecommendation,
    ReportRequirementMatch,
)

__all__ = [
    "ExtractionResult",
    "ExtractionStatus",
    "PDFReportInput",
    "PageResult",
    "ReportCategoryScore",
    "ReportRecommendation",
    "ReportRequirementMatch",
]
