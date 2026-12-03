"""
Appwrite TablesDB and Storage read layer for generate-report Function.

Reads persisted analysis, requirement match, recommendation, job, resume metadata,
profile, and report records using user-scoped authentication and explicit ownership
verification. Never reads raw CV PDF bytes from private storage.
"""

from __future__ import annotations

import logging
from typing import Any

from appwrite.client import Client
from appwrite.exception import AppwriteException
from appwrite.query import Query
from appwrite.services.storage import Storage
from appwrite.services.tables_db import TablesDB

from src.exceptions import (
    AccessDeniedError,
    AnalysisNotFoundError,
    InternalError,
)

logger = logging.getLogger("generate_report.data")


def make_user_client(jwt: str, endpoint: str, project_id: str) -> Client:
    """Create an Appwrite Client scoped to the caller session JWT."""
    client = Client()
    client.set_endpoint(endpoint)
    client.set_project(project_id)
    client.set_jwt(jwt)
    return client


def make_server_client(api_key: str, endpoint: str, project_id: str) -> Client:
    """Create an Appwrite Client using the scoped server API key."""
    client = Client()
    client.set_endpoint(endpoint)
    client.set_project(project_id)
    client.set_key(api_key)
    return client


def normalize_row(row: Any) -> dict[str, Any]:
    """Normalize an Appwrite Row model or raw dict into a flat attribute dict."""
    if isinstance(row, dict):
        return row

    if hasattr(row, "data") and hasattr(row, "id"):
        result = dict(row.data) if isinstance(row.data, dict) else {}
        result["$id"] = row.id
        result["id"] = row.id
        if getattr(row, "createdat", None):
            result["$createdAt"] = row.createdat
        if getattr(row, "updatedat", None):
            result["$updatedAt"] = row.updatedat
        if getattr(row, "tableid", None):
            result["$tableId"] = row.tableid
        if getattr(row, "databaseid", None):
            result["$databaseId"] = row.databaseid
        if getattr(row, "permissions", None) is not None:
            result["$permissions"] = row.permissions
        return result

    if hasattr(row, "to_dict") and callable(row.to_dict):
        d = row.to_dict()
        if isinstance(d, dict):
            nested = d.get("data")
            if isinstance(nested, dict):
                merged = dict(nested)
                row_id = d.get("$id", getattr(row, "id", ""))
                merged["$id"] = row_id
                merged["id"] = row_id
                if "$createdAt" in d:
                    merged["$createdAt"] = d["$createdAt"]
                return merged
            return d

    return {}


def normalize_row_list(result: Any) -> list[dict[str, Any]]:
    """Extract and normalize rows from an Appwrite RowList or raw dict."""
    if isinstance(result, dict):
        raw_rows = result.get("rows", result.get("documents", []))
    elif hasattr(result, "rows"):
        raw_rows = result.rows
    elif hasattr(result, "documents"):
        raw_rows = result.documents
    elif hasattr(result, "to_dict") and callable(result.to_dict):
        d = result.to_dict()
        raw_rows = d.get("rows", d.get("documents", [])) if isinstance(d, dict) else []
    else:
        raw_rows = []

    if not isinstance(raw_rows, (list, tuple)):
        return []
    return [normalize_row(r) for r in raw_rows]


def get_analysis(
    client: Client,
    database_id: str,
    analysis_id: str,
    expected_user_id: str,
) -> dict[str, Any]:
    """Fetch analysis record and strictly verify caller ownership."""
    tables = TablesDB(client)
    try:
        raw = tables.get_row(database_id, "analyses", analysis_id)
    except AppwriteException as exc:
        if exc.code == 404:
            raise AnalysisNotFoundError() from exc
        if exc.code in (401, 403):
            raise AccessDeniedError() from exc
        logger.error("Failed reading analysis %s (code %s)", analysis_id, exc.code)
        raise InternalError("Database error reading analysis.") from exc

    doc = normalize_row(raw)
    if doc.get("user_id") != expected_user_id:
        logger.warning("Analysis ownership mismatch for %s", analysis_id)
        raise AccessDeniedError("Caller does not own this analysis record.")
    return doc


def get_resume_metadata(
    client: Client,
    database_id: str,
    resume_id: str,
    expected_user_id: str,
) -> dict[str, Any] | None:
    """Fetch resume metadata if still present; return None if resume was deleted."""
    tables = TablesDB(client)
    try:
        raw = tables.get_row(database_id, "resumes", resume_id)
    except AppwriteException as exc:
        if exc.code == 404:
            return None
        if exc.code in (401, 403):
            raise AccessDeniedError() from exc
        logger.warning(
            "Failed reading resume %s metadata (code %s)", resume_id, exc.code
        )
        return None

    doc = normalize_row(raw)
    if doc.get("user_id") != expected_user_id:
        raise AccessDeniedError("Caller does not own the referenced CV record.")
    return doc


def get_job_metadata(
    client: Client,
    database_id: str,
    job_id: str,
    expected_user_id: str,
) -> dict[str, Any] | None:
    """Fetch job metadata if still present; return None if job was deleted."""
    tables = TablesDB(client)
    try:
        raw = tables.get_row(database_id, "jobs", job_id)
    except AppwriteException as exc:
        if exc.code == 404:
            return None
        if exc.code in (401, 403):
            raise AccessDeniedError() from exc
        logger.warning("Failed reading job %s metadata (code %s)", job_id, exc.code)
        return None

    doc = normalize_row(raw)
    if doc.get("user_id") != expected_user_id:
        raise AccessDeniedError("Caller does not own the referenced job record.")
    return doc


def get_job_requirements(
    client: Client,
    database_id: str,
    job_id: str,
) -> list[dict[str, Any]]:
    """Fetch structured requirements for the referenced job."""
    tables = TablesDB(client)
    try:
        result = tables.list_rows(
            database_id,
            "job_requirements",
            queries=[
                Query.equal("job_id", job_id),
                Query.order_asc("$createdAt"),
                Query.limit(100),
            ],
        )
        return normalize_row_list(result)
    except AppwriteException as exc:
        if exc.code == 404:
            return []
        if exc.code in (401, 403):
            raise AccessDeniedError() from exc
        logger.warning(
            "Failed listing job requirements for %s (code %s)", job_id, exc.code
        )
        return []


def get_profile_display_name(
    client: Client,
    database_id: str,
    user_id: str,
) -> str | None:
    """Fetch optional display name from profiles/<user_id>, tolerating missing row."""
    tables = TablesDB(client)
    try:
        raw = tables.get_row(database_id, "profiles", user_id)
    except AppwriteException as exc:
        if exc.code in (404, 401, 403):
            return None
        return None

    doc = normalize_row(raw)
    name = doc.get("display_name")
    if isinstance(name, str) and name.strip():
        return name.strip()
    return None


def get_requirement_matches(
    client: Client,
    database_id: str,
    analysis_id: str,
) -> list[dict[str, Any]]:
    """Fetch persisted requirement_matches rows for an analysis."""
    tables = TablesDB(client)
    try:
        result = tables.list_rows(
            database_id,
            "requirement_matches",
            queries=[Query.equal("analysis_id", analysis_id), Query.limit(100)],
        )
        return normalize_row_list(result)
    except AppwriteException as exc:
        if exc.code in (401, 403):
            raise AccessDeniedError() from exc
        logger.error(
            "Failed listing requirement matches for %s (code %s)", analysis_id, exc.code
        )
        raise InternalError("Database error reading requirement matches.") from exc


def get_recommendations(
    client: Client,
    database_id: str,
    analysis_id: str,
) -> list[dict[str, Any]]:
    """Fetch persisted recommendations rows ordered by priority ASC (1 = highest)."""
    tables = TablesDB(client)
    try:
        result = tables.list_rows(
            database_id,
            "recommendations",
            queries=[
                Query.equal("analysis_id", analysis_id),
                Query.order_asc("priority"),
                Query.limit(100),
            ],
        )
        return normalize_row_list(result)
    except AppwriteException as exc:
        if exc.code in (401, 403):
            raise AccessDeniedError() from exc
        logger.error(
            "Failed listing recommendations for %s (code %s)", analysis_id, exc.code
        )
        raise InternalError("Database error reading recommendations.") from exc


def find_existing_reports(
    client: Client,
    database_id: str,
    analysis_id: str,
    user_id: str,
) -> list[dict[str, Any]]:
    """List existing reports rows owned by user for a given analysis (newest first)."""
    tables = TablesDB(client)
    try:
        result = tables.list_rows(
            database_id,
            "reports",
            queries=[
                Query.equal("analysis_id", analysis_id),
                Query.equal("user_id", user_id),
                Query.order_desc("$createdAt"),
                Query.limit(10),
            ],
        )
        return normalize_row_list(result)
    except AppwriteException as exc:
        if exc.code in (401, 403):
            raise AccessDeniedError() from exc
        logger.error(
            "Failed querying existing reports for %s (code %s)", analysis_id, exc.code
        )
        raise InternalError("Database error checking existing reports.") from exc


def report_file_exists(
    server_client: Client,
    bucket_id: str,
    storage_file_id: str,
) -> bool:
    """Confirm that the report file still exists in private Storage."""
    storage = Storage(server_client)
    try:
        storage.get_file(bucket_id, storage_file_id)
        return True
    except AppwriteException as exc:
        if exc.code == 404:
            return False
        logger.warning(
            "Unable to verify storage file %s existence (code %s)",
            storage_file_id,
            exc.code,
        )
        return False


def download_report_file(
    server_client: Client,
    bucket_id: str,
    storage_file_id: str,
) -> bytes | None:
    """Download and validate an existing report PDF from private Storage."""
    storage = Storage(server_client)
    try:
        raw = storage.get_file_download(bucket_id, storage_file_id)
    except AppwriteException as exc:
        logger.warning(
            "Unable to download storage file %s (code %s)",
            storage_file_id,
            exc.code,
        )
        return None

    pdf_bytes = bytes(raw) if isinstance(raw, (bytes, bytearray, memoryview)) else b""
    if not pdf_bytes.startswith(b"%PDF-"):
        logger.warning(
            "Existing storage file %s is empty or missing PDF signature",
            storage_file_id,
        )
        return None
    return pdf_bytes
