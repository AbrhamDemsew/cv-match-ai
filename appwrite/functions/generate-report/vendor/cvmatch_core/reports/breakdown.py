"""
Deterministic display-breakdown reconstruction from persisted analysis records.

Used by PDF report generation to reconstruct per-category point subtotals from
persisted `requirement_matches` and `job_requirements` rows without re-invoking AI
or mutating the persisted authoritative scores on `analyses`.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

from cvmatch_core.models.report import ReportCategoryScore

DEFAULT_CATEGORY_WEIGHTS: dict[str, float] = {
    "required_technical_skills": 30.0,
    "relevant_experience": 20.0,
    "education_qualifications": 15.0,
    "relevant_projects": 15.0,
    "responsibilities_alignment": 10.0,
    "preferred_skills": 10.0,
}

CATEGORY_DISPLAY_NAMES: dict[str, str] = {
    "required_technical_skills": "Required Technical Skills",
    "relevant_experience": "Relevant Experience",
    "education_qualifications": "Education & Qualifications",
    "relevant_projects": "Relevant Projects",
    "responsibilities_alignment": "Responsibilities Alignment",
    "preferred_skills": "Preferred Skills",
}

CATEGORY_ALIASES: dict[str, str] = {
    "required_skill": "required_technical_skills",
    "required_skills": "required_technical_skills",
    "required_technical_skills": "required_technical_skills",
    "technical_skills": "required_technical_skills",
    "experience": "relevant_experience",
    "relevant_experience": "relevant_experience",
    "work_experience": "relevant_experience",
    "education": "education_qualifications",
    "education_qualifications": "education_qualifications",
    "qualifications": "education_qualifications",
    "project": "relevant_projects",
    "projects": "relevant_projects",
    "relevant_projects": "relevant_projects",
    "responsibility": "responsibilities_alignment",
    "responsibilities": "responsibilities_alignment",
    "responsibilities_alignment": "responsibilities_alignment",
    "preferred_skill": "preferred_skills",
    "preferred_skills": "preferred_skills",
    "nice_to_have": "preferred_skills",
    "other": "relevant_projects",
}

MATCH_STATUS_SCORES: dict[str, float] = {
    "matched": 1.0,
    "partially_matched": 0.5,
    "not_demonstrated": 0.0,
    "explicitly_missing": 0.0,
}


def resolve_category(raw_category: str | None) -> str:
    """Normalize arbitrary requirement category strings to canonical keys."""
    if not raw_category:
        return "required_technical_skills"
    cleaned = raw_category.strip().lower().replace(" ", "_").replace("-", "_")
    return CATEGORY_ALIASES.get(cleaned, "required_technical_skills")


def normalize_match_score(status: str) -> float:
    """Authoritatively map match status to 1.0, 0.5, or 0.0."""
    return MATCH_STATUS_SCORES.get(status, 0.0)


def build_category_breakdown_from_persisted(
    persisted_matches: Sequence[Mapping[str, Any]],
    requirements_by_id: Mapping[str, Mapping[str, Any]],
    persisted_compatibility_score: float,
) -> tuple[list[ReportCategoryScore], bool, float, str | None]:
    """
    Aggregate persisted requirement matches into canonical category subtotals.

    Does NOT alter the authoritative persisted `compatibility_score`. If job
    requirements were edited or deleted after the analysis ran, attaches a clear
    disclosure note explaining any variance.
    """
    category_buckets: dict[str, list[tuple[float, float]]] = {
        cat: [] for cat in DEFAULT_CATEGORY_WEIGHTS
    }
    missing_req_meta = False

    for match in persisted_matches:
        req_id = str(match.get("requirement_id", ""))
        status = str(match.get("status", "not_demonstrated"))
        score = normalize_match_score(status)

        req_meta = requirements_by_id.get(req_id)
        if req_meta is None:
            missing_req_meta = True
            req_meta = {}

        category = resolve_category(
            str(req_meta.get("category", "required_technical_skills"))
        )
        raw_weight = req_meta.get("weight", 1.0)
        try:
            req_weight = max(0.1, min(10.0, float(raw_weight)))
        except (ValueError, TypeError):
            req_weight = 1.0

        if category not in category_buckets:
            category_buckets[category] = []
        category_buckets[category].append((score, req_weight))

    category_scores: list[ReportCategoryScore] = []
    active_categories: list[str] = []
    reconstructed_total = 0.0

    for cat, base_weight in DEFAULT_CATEGORY_WEIGHTS.items():
        items = category_buckets.get(cat, [])
        if items:
            active_categories.append(cat)
            total_weight = sum(w for _, w in items)
            earned_weighted = sum(score * w for score, w in items)
            ratio = earned_weighted / total_weight if total_weight > 0 else 0.0
            achieved = round(ratio * base_weight, 2)
            reconstructed_total += achieved
            pct = round((achieved / base_weight) * 100) if base_weight > 0 else 0
            category_scores.append(
                ReportCategoryScore(
                    category=cat,
                    display_name=CATEGORY_DISPLAY_NAMES.get(cat, cat),
                    weight=base_weight,
                    achieved=achieved,
                    max_possible=base_weight,
                    percentage=max(0, min(100, int(pct))),
                    is_active=True,
                )
            )
        else:
            category_scores.append(
                ReportCategoryScore(
                    category=cat,
                    display_name=CATEGORY_DISPLAY_NAMES.get(cat, cat),
                    weight=base_weight,
                    achieved=0.0,
                    max_possible=base_weight,
                    percentage=0,
                    is_active=False,
                )
            )

    reconstructed_overall = round(max(0.0, min(100.0, reconstructed_total)), 1)
    total_evaluable_weight = round(
        sum(DEFAULT_CATEGORY_WEIGHTS[cat] for cat in active_categories), 1
    )
    is_sparse_job = len(active_categories) < 3 or total_evaluable_weight < 60.0

    breakdown_note: str | None = None
    if persisted_matches and (
        missing_req_meta
        or abs(reconstructed_overall - persisted_compatibility_score) > 0.2
    ):
        breakdown_note = (
            "Note: Job requirements were modified or removed after this analysis ran. "
            "Headline scores above reflect the original persisted analysis snapshot."
        )

    return category_scores, is_sparse_job, total_evaluable_weight, breakdown_note
