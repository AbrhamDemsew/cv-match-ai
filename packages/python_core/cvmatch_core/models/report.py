"""Pydantic v2 data contracts for CVMatch AI PDF reports."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

MatchStatus = Literal[
    "matched",
    "partially_matched",
    "not_demonstrated",
    "explicitly_missing",
]


class ReportCategoryScore(BaseModel):
    """Display breakdown for one canonical scoring category."""

    category: str
    display_name: str
    weight: float = Field(ge=0.0, le=100.0)
    achieved: float = Field(ge=0.0, le=100.0)
    max_possible: float = Field(ge=0.0, le=100.0)
    percentage: int = Field(default=0, ge=0, le=100)
    is_active: bool = True


class ReportRequirementMatch(BaseModel):
    """Persisted requirement assessment joined with job requirement metadata."""

    requirement_id: str
    requirement_description: str
    category: str = "required_technical_skills"
    importance: str = "required"
    weight: float = Field(default=1.0, ge=0.0)
    status: str
    match_score: float = Field(default=0.0, ge=0.0, le=1.0)
    evidence: str | None = None
    source_section: str | None = None
    source_page: int | None = Field(default=None, ge=1)
    explanation: str | None = None


class ReportRecommendation(BaseModel):
    """Persisted recommendation entry ordered by priority (1 = highest)."""

    category: str
    priority: int = Field(ge=1, le=5)
    title: str
    description: str
    suggested_action: str | None = None

    @field_validator("priority", mode="before")
    @classmethod
    def _coerce_priority(cls, value: Any) -> Any:
        if isinstance(value, str):
            cleaned = value.strip().lower()
            mapping = {"high": 1, "medium": 3, "low": 5}
            if cleaned in mapping:
                return mapping[cleaned]
        return value

    @property
    def priority_label(self) -> Literal["High", "Medium", "Low"]:
        if self.priority <= 2:
            return "High"
        if self.priority == 3:
            return "Medium"
        return "Low"


class PDFReportInput(BaseModel):
    """Validated persisted analysis snapshot rendered into a PDF report."""

    report_id: str = Field(min_length=1, max_length=64)
    analysis_id: str = Field(min_length=1, max_length=64)
    generated_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    candidate_label: str = Field(default="Candidate", max_length=128)
    cv_filename: str = Field(min_length=1, max_length=255)
    cv_page_count: int | None = Field(default=None, ge=1)
    job_title: str = Field(min_length=1, max_length=200)
    company_name: str | None = Field(default=None, max_length=200)
    scoring_version: str = Field(default="1.0", max_length=32)
    model_id: str | None = Field(default=None, max_length=100)
    analysis_completed_at: str | None = Field(default=None, max_length=64)
    compatibility_score: float = Field(ge=0.0, le=100.0)
    ats_score: float = Field(ge=0.0, le=100.0)
    requirement_coverage: float = Field(ge=0.0, le=1.0)
    category_scores: list[ReportCategoryScore] = Field(default_factory=list)
    is_sparse_job: bool = False
    total_evaluable_weight: float = Field(default=0.0, ge=0.0, le=100.0)
    category_breakdown_note: str | None = None
    matches: list[ReportRequirementMatch] = Field(default_factory=list)
    recommendations: list[ReportRecommendation] = Field(default_factory=list)
