"""
generate-report Appwrite Function Entrypoint.

Generates and privately stores a PDF compatibility report from already-persisted
analysis results without re-invoking Google Gemini or altering saved scores.
"""

from __future__ import annotations

import base64
import logging
import os
import sys
from datetime import UTC, datetime
from typing import Any

_src_dir = os.path.dirname(os.path.abspath(__file__))
_root_dir = os.path.abspath(os.path.join(_src_dir, ".."))
_vendor_dir = os.path.join(_root_dir, "vendor")

for _p in (_root_dir, _vendor_dir):
    if os.path.isdir(_p) and _p not in sys.path:
        sys.path.insert(0, _p)

from appwrite.id import ID
from cvmatch_core.exceptions import CVMatchCoreError
from cvmatch_core.models.report import (
    PDFReportInput,
    ReportRecommendation,
    ReportRequirementMatch,
)
from cvmatch_core.reports import (
    build_category_breakdown_from_persisted,
    generate_report_pdf,
)

from src.auth import extract_caller_identity, verify_caller_identity
from src.config import load_config
from src.data import (
    download_report_file,
    find_existing_reports,
    get_analysis,
    get_job_metadata,
    get_job_requirements,
    get_profile_display_name,
    get_recommendations,
    get_requirement_matches,
    get_resume_metadata,
    make_server_client,
    make_user_client,
)
from src.exceptions import (
    AnalysisNotCompletedError,
    InvalidRequestError,
    ReportFunctionError,
    ReportGenerationError,
)
from src.persistence import (
    delete_report_file,
    delete_report_record,
    upload_and_create_report,
)
from src.schemas import ReportRequest

logger = logging.getLogger("generate_report")


def _parse_request(body: Any) -> ReportRequest:
    if isinstance(body, dict):
        return ReportRequest.model_validate(body)
    if isinstance(body, str):
        return ReportRequest.model_validate_json(body)
    if isinstance(body, (bytes, bytearray)):
        return ReportRequest.model_validate_json(body.decode("utf-8"))
    raise ValueError("Request body must be a valid JSON object or string.")


def _sanitize_error_detail(exc: Exception, config: Any | None = None) -> str:
    """Format an exception message for logs while redacting secrets and JWTs."""
    detail = str(exc).strip() or type(exc).__name__
    if config is not None:
        api_key = getattr(config, "appwrite_api_key", None)
        if isinstance(api_key, str) and api_key:
            detail = detail.replace(api_key, "[REDACTED]")
    # Redact compact JWT-like tokens if an upstream error string echoes one
    parts: list[str] = []
    for token in detail.split():
        if token.startswith("eyJ") and token.count(".") >= 2:
            parts.append("[REDACTED_JWT]")
        else:
            parts.append(token)
    sanitized = " ".join(parts)
    if len(sanitized) > 400:
        return f"{sanitized[:397]}..."
    return sanitized


def _coerce_priority(raw_priority: Any) -> int:
    if isinstance(raw_priority, int) and not isinstance(raw_priority, bool):
        return max(1, min(5, raw_priority))
    if isinstance(raw_priority, float):
        return max(1, min(5, int(raw_priority)))
    if isinstance(raw_priority, str):
        cleaned = raw_priority.strip().lower()
        mapping = {"high": 1, "medium": 3, "low": 5}
        if cleaned in mapping:
            return mapping[cleaned]
        if cleaned.isdigit():
            return max(1, min(5, int(cleaned)))
    return 3


def _build_report_input(
    *,
    report_id: str,
    analysis_doc: dict[str, Any],
    matches_docs: list[dict[str, Any]],
    recs_docs: list[dict[str, Any]],
    resume_doc: dict[str, Any] | None,
    job_doc: dict[str, Any] | None,
    job_reqs: list[dict[str, Any]],
    candidate_label: str | None,
) -> PDFReportInput:
    req_by_id = {
        str(r.get("$id", r.get("id", ""))): r
        for r in job_reqs
        if r.get("$id") or r.get("id")
    }

    compat_score = float(analysis_doc.get("compatibility_score") or 0.0)
    ats_score = float(analysis_doc.get("ats_score") or 0.0)
    coverage = float(analysis_doc.get("requirement_coverage") or 0.0)

    cat_scores, is_sparse, total_weight, breakdown_note = (
        build_category_breakdown_from_persisted(
            matches_docs,
            req_by_id,
            compat_score,
        )
    )

    report_matches: list[ReportRequirementMatch] = []
    for m in matches_docs:
        req_id = str(m.get("requirement_id", ""))
        req_meta = req_by_id.get(req_id, {})
        raw_weight = req_meta.get("weight", 1.0)
        try:
            weight_val = max(0.0, float(raw_weight))
        except (ValueError, TypeError):
            weight_val = 1.0

        raw_page = m.get("source_page")
        page_val = (
            int(raw_page) if isinstance(raw_page, int) and raw_page >= 1 else None
        )

        report_matches.append(
            ReportRequirementMatch(
                requirement_id=req_id or "unknown",
                requirement_description=str(
                    req_meta.get("description") or f"Requirement ({req_id[:8]})"
                ),
                category=str(req_meta.get("category") or "required_technical_skills"),
                importance=str(req_meta.get("importance") or "required"),
                weight=weight_val,
                status=str(m.get("status") or "not_demonstrated"),
                match_score=max(0.0, min(1.0, float(m.get("match_score") or 0.0))),
                evidence=m.get("evidence") or None,
                source_section=m.get("source_section") or None,
                source_page=page_val,
                explanation=m.get("explanation") or None,
            )
        )

    report_recs: list[ReportRecommendation] = []
    for r in recs_docs:
        raw_action = r.get("suggested_action")
        suggested_action = (
            raw_action.strip()
            if isinstance(raw_action, str) and raw_action.strip()
            else None
        )
        report_recs.append(
            ReportRecommendation(
                category=str(r.get("category") or "general"),
                priority=_coerce_priority(r.get("priority")),
                title=str(r.get("title") or "Recommendation"),
                description=str(r.get("description") or ""),
                suggested_action=suggested_action,
            )
        )

    cv_filename = (
        str(resume_doc.get("original_filename"))
        if resume_doc and resume_doc.get("original_filename")
        else "Uploaded CV (Deleted or Unavailable)"
    )
    raw_pages = resume_doc.get("page_count") if resume_doc else None
    cv_page_count = (
        int(raw_pages) if isinstance(raw_pages, int) and raw_pages >= 1 else None
    )

    job_title = (
        str(job_doc.get("title"))
        if job_doc and job_doc.get("title")
        else "Target Job Opportunity"
    )
    company_name = (
        str(job_doc.get("company_name")).strip()
        if job_doc and job_doc.get("company_name")
        else None
    )

    return PDFReportInput(
        report_id=report_id,
        analysis_id=str(analysis_doc.get("$id", analysis_doc.get("id", ""))),
        generated_at=datetime.now(UTC),
        candidate_label=candidate_label or "Candidate",
        cv_filename=cv_filename,
        cv_page_count=cv_page_count,
        job_title=job_title,
        company_name=company_name or None,
        scoring_version=str(analysis_doc.get("scoring_version") or "1.0"),
        model_id=(
            str(analysis_doc.get("model_id")) if analysis_doc.get("model_id") else None
        ),
        analysis_completed_at=(
            str(analysis_doc.get("completed_at"))
            if analysis_doc.get("completed_at")
            else None
        ),
        compatibility_score=max(0.0, min(100.0, compat_score)),
        ats_score=max(0.0, min(100.0, ats_score)),
        requirement_coverage=max(0.0, min(1.0, coverage)),
        category_scores=cat_scores,
        is_sparse_job=is_sparse,
        total_evaluable_weight=total_weight,
        category_breakdown_note=breakdown_note,
        matches=report_matches,
        recommendations=report_recs,
    )


def _build_report_response(
    *,
    report_id: str,
    analysis_id: str,
    storage_file_id: str,
    reused: bool,
    pdf_bytes: bytes,
) -> dict[str, Any]:
    """Build the generate-report 200 JSON payload without logging PDF bytes."""
    return {
        "reportId": report_id,
        "analysisId": analysis_id,
        "storageFileId": storage_file_id,
        "status": "ready",
        "reused": reused,
        "pdfBase64": base64.b64encode(pdf_bytes).decode("ascii"),
    }


def main(context: Any) -> Any:
    """Appwrite Function handler for PDF compatibility report generation."""
    config: Any | None = None
    try:
        try:
            req_body = getattr(context.req, "body", None)
            if req_body is None:
                req_body = getattr(context.req, "body_json", None)
            if req_body is None:
                req_body = getattr(context.req, "body_raw", None)
            request = _parse_request(req_body)
        except Exception as parse_err:
            context.error(f"Malformed report request body: {type(parse_err).__name__}")
            raise InvalidRequestError() from parse_err

        headers = getattr(context.req, "headers", {}) or {}
        preliminary_identity = extract_caller_identity(headers)

        try:
            config = load_config()
        except RuntimeError as cfg_err:
            context.error(
                f"Configuration error in generate-report: "
                f"{_sanitize_error_detail(cfg_err)}"
            )
            return context.res.json(
                {
                    "error": "INTERNAL_ERROR",
                    "message": "Report service configuration is incomplete.",
                },
                500,
            )

        # Verify caller identity via JWT + Account API before accessing any records
        user_client = make_user_client(
            preliminary_identity.user_jwt,
            config.appwrite_endpoint,
            config.appwrite_project_id,
        )
        identity = verify_caller_identity(headers, user_client)
        server_client = make_server_client(
            config.appwrite_api_key,
            config.appwrite_endpoint,
            config.appwrite_project_id,
        )

        # Verify analysis ownership and completed state
        analysis_doc = get_analysis(
            user_client, config.database_id, request.analysis_id, identity.user_id
        )
        if analysis_doc.get("status") != "completed":
            raise AnalysisNotCompletedError()

        # Check existing reports to prevent duplicates
        existing_reports = find_existing_reports(
            user_client, config.database_id, request.analysis_id, identity.user_id
        )
        if not request.regenerate and existing_reports:
            for existing in existing_reports:
                existing_id = str(existing.get("$id", existing.get("id", "")))
                existing_file_id = str(existing.get("storage_file_id", ""))
                cached_pdf_bytes = (
                    download_report_file(
                        server_client, config.reports_bucket_id, existing_file_id
                    )
                    if existing_id and existing_file_id
                    else None
                )
                if cached_pdf_bytes is not None:
                    logger.info(
                        "Reusing existing report %s for analysis %s",
                        existing_id,
                        request.analysis_id,
                    )
                    return context.res.json(
                        _build_report_response(
                            report_id=existing_id,
                            analysis_id=request.analysis_id,
                            storage_file_id=existing_file_id,
                            reused=True,
                            pdf_bytes=cached_pdf_bytes,
                        ),
                        200,
                    )

        # Fetch persisted records for PDF rendering (never calls Gemini)
        resume_id = str(analysis_doc.get("resume_id", ""))
        job_id = str(analysis_doc.get("job_id", ""))

        resume_doc = (
            get_resume_metadata(
                user_client, config.database_id, resume_id, identity.user_id
            )
            if resume_id
            else None
        )
        job_doc = (
            get_job_metadata(user_client, config.database_id, job_id, identity.user_id)
            if job_id
            else None
        )
        job_reqs = (
            get_job_requirements(user_client, config.database_id, job_id)
            if job_id
            else []
        )
        candidate_label = get_profile_display_name(
            user_client, config.database_id, identity.user_id
        )
        matches_docs = get_requirement_matches(
            user_client, config.database_id, request.analysis_id
        )
        recs_docs = get_recommendations(
            user_client, config.database_id, request.analysis_id
        )

        new_report_id = ID.unique()
        report_input = _build_report_input(
            report_id=new_report_id,
            analysis_doc=analysis_doc,
            matches_docs=matches_docs,
            recs_docs=recs_docs,
            resume_doc=resume_doc,
            job_doc=job_doc,
            job_reqs=job_reqs,
            candidate_label=candidate_label,
        )

        try:
            pdf_bytes = generate_report_pdf(report_input)
        except CVMatchCoreError as core_err:
            logger.error("ReportLab PDF rendering failed: %s", core_err.message)
            raise ReportGenerationError() from core_err

        report_id, storage_file_id = upload_and_create_report(
            server_client=server_client,
            database_id=config.database_id,
            bucket_id=config.reports_bucket_id,
            user_id=identity.user_id,
            analysis_id=request.analysis_id,
            pdf_bytes=pdf_bytes,
            report_id=new_report_id,
        )

        # Clean up replaced/stale report rows and storage files after success
        for old in existing_reports:
            old_id = str(old.get("$id", old.get("id", "")))
            old_file_id = str(old.get("storage_file_id", ""))
            if old_file_id and old_file_id != storage_file_id:
                delete_report_file(server_client, config.reports_bucket_id, old_file_id)
            if old_id and old_id != report_id:
                delete_report_record(server_client, config.database_id, old_id)

        logger.info(
            "Generated report %s (%d bytes) for analysis %s",
            report_id,
            len(pdf_bytes),
            request.analysis_id,
        )
        return context.res.json(
            _build_report_response(
                report_id=report_id,
                analysis_id=request.analysis_id,
                storage_file_id=storage_file_id,
                reused=False,
                pdf_bytes=pdf_bytes,
            ),
            200,
        )

    except ReportFunctionError as fn_err:
        context.error(
            f"Report generation failed with {fn_err.error_code}: {fn_err.message}"
        )
        return context.res.json(
            {"error": fn_err.error_code, "message": fn_err.message},
            fn_err.status_code,
        )
    except Exception as unexpected:  # noqa: BLE001
        safe_detail = _sanitize_error_detail(unexpected, config)
        context.error(
            f"Unhandled error in generate-report ({type(unexpected).__name__}): "
            f"{safe_detail}"
        )
        return context.res.json(
            {
                "error": "INTERNAL_ERROR",
                "message": "An unexpected error occurred while generating the report.",
            },
            500,
        )
