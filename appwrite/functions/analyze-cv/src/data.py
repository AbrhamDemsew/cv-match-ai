"""
Appwrite data and storage access layer for analyze-cv Function.

Provides authenticated user-scoped reads and server-scoped operations.
Enforces explicit resource ownership verification for resumes and jobs.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta
from typing import Any

from appwrite.client import Client
from appwrite.exception import AppwriteException
from appwrite.query import Query
from appwrite.services.databases import Databases
from appwrite.services.storage import Storage

from src.exceptions import (
    AccessDeniedError,
    AnalysisNotFoundError,
    InternalError,
    JobNotFoundError,
    QuotaExceededError,
    ResumeNotFoundError,
)

logger = logging.getLogger("analyze_cv.data")


def make_user_client(jwt: str, endpoint: str, project_id: str) -> Client:
    """Create an Appwrite Client scoped to the user session JWT."""
    client = Client()
    client.set_endpoint(endpoint)
    client.set_project(project_id)
    client.set_jwt(jwt)
    return client


def make_server_client(api_key: str, endpoint: str, project_id: str) -> Client:
    """Create an Appwrite Client using the privileged server API key."""
    client = Client()
    client.set_endpoint(endpoint)
    client.set_project(project_id)
    client.set_key(api_key)
    return client


def normalize_document(doc: Any) -> dict[str, Any]:
    """
    Normalize an Appwrite Document model or raw dictionary into a flat dictionary.

    Preserves document ID as both '$id' and 'id', and merges custom document attributes
    from `data` into top-level keys for backwards and downstream compatibility.
    """
    if isinstance(doc, dict):
        return doc

    # Appwrite Python SDK Document model (AppwriteModel / BaseModel)
    if hasattr(doc, "data") and hasattr(doc, "id"):
        result = dict(doc.data) if isinstance(doc.data, dict) else {}
        result["$id"] = doc.id
        result["id"] = doc.id
        if hasattr(doc, "collection_id"):
            result["$collectionId"] = doc.collection_id
        if hasattr(doc, "database_id"):
            result["$databaseId"] = doc.database_id
        if hasattr(doc, "createdat") and "$createdAt" not in result:
            result["$createdAt"] = doc.createdat
        if hasattr(doc, "updatedat") and "$updatedAt" not in result:
            result["$updatedAt"] = doc.updatedat
        if hasattr(doc, "permissions"):
            result["$permissions"] = doc.permissions
        return result

    if hasattr(doc, "to_dict") and callable(doc.to_dict):
        d = doc.to_dict()
        if isinstance(d, dict):
            nested_data = d.get("data")
            if isinstance(nested_data, dict):
                merged = dict(nested_data)
                doc_id = d.get("$id", getattr(doc, "id", ""))
                merged["$id"] = doc_id
                merged["id"] = doc_id
                if "$createdAt" in d and "$createdAt" not in merged:
                    merged["$createdAt"] = d["$createdAt"]
                if "$updatedAt" in d and "$updatedAt" not in merged:
                    merged["$updatedAt"] = d["$updatedAt"]
                return merged
            return d

    return {}


def normalize_document_list(result: Any) -> list[dict[str, Any]]:
    """
    Extract and normalize documents from an Appwrite DocumentList model or dictionary.
    """
    if isinstance(result, dict):
        raw_docs = result.get("documents", [])
    elif hasattr(result, "documents"):
        raw_docs = result.documents
    elif hasattr(result, "to_dict") and callable(result.to_dict):
        d = result.to_dict()
        raw_docs = d.get("documents", []) if isinstance(d, dict) else []
    else:
        raw_docs = []

    if not isinstance(raw_docs, (list, tuple)):
        return []

    return [normalize_document(doc) for doc in raw_docs]


def get_resume(
    client: Client,
    database_id: str,
    resume_id: str,
    expected_user_id: str,
) -> dict[str, Any]:
    """
    Fetch resume metadata and verify caller ownership.

    Raises:
        ResumeNotFoundError: If resume does not exist or user_id does not match caller.
        AccessDeniedError: If caller lacks permission to read the row.
    """
    databases = Databases(client)
    try:
        raw_doc = databases.get_document(database_id, "resumes", resume_id)
    except AppwriteException as exc:
        if exc.code == 404:
            raise ResumeNotFoundError() from exc
        if exc.code in (401, 403):
            raise AccessDeniedError() from exc
        logger.error("Failed to read resume document %s: %s", resume_id, exc.message)
        raise InternalError("Database error reading resume.") from exc

    doc = normalize_document(raw_doc)

    # Enforce explicit ownership check
    doc_user_id = doc.get("user_id")
    if doc_user_id != expected_user_id:
        logger.warning(
            "Resume ownership mismatch: document owner does not match caller."
        )
        raise ResumeNotFoundError()

    return doc


def get_analysis(
    client: Client,
    database_id: str,
    analysis_id: str,
    expected_user_id: str,
) -> dict[str, Any]:
    """
    Fetch analyses metadata and verify caller ownership.

    Raises:
        AnalysisNotFoundError: If analysis record does not exist.
        AccessDeniedError: If caller lacks permission or user_id does not match caller.
    """
    databases = Databases(client)
    try:
        raw_doc = databases.get_document(database_id, "analyses", analysis_id)
    except AppwriteException as exc:
        if exc.code == 404:
            raise AnalysisNotFoundError() from exc
        if exc.code in (401, 403):
            raise AccessDeniedError() from exc
        logger.error(
            "Failed to read analysis document %s: %s", analysis_id, exc.message
        )
        raise InternalError("Database error reading analysis.") from exc

    doc = normalize_document(raw_doc)

    # Enforce explicit ownership check
    doc_user_id = doc.get("user_id")
    if doc_user_id != expected_user_id:
        logger.warning(
            "Analysis ownership mismatch: document owner does not match caller."
        )
        raise AccessDeniedError("Caller does not own this analysis record.")

    return doc


def download_resume_pdf(
    client: Client,
    bucket_id: str,
    file_id: str,
) -> bytes:
    """
    Download private PDF bytes from Appwrite Storage.

    Args:
        client: Storage-scoped client (typically server client with storage.read scope).
        bucket_id: Resumes bucket ID.
        file_id: Storage file ID.

    Returns:
        Raw PDF file bytes.

    Raises:
        ResumeNotFoundError: If file does not exist in storage.
        AccessDeniedError: If storage read is denied.
    """
    storage = Storage(client)
    try:
        content = storage.get_file_download(bucket_id, file_id)
        if isinstance(content, str):
            return content.encode("latin-1")
        return bytes(content)
    except AppwriteException as exc:
        if exc.code == 404:
            raise ResumeNotFoundError(
                "Private resume file not found in storage."
            ) from exc
        if exc.code in (401, 403):
            raise AccessDeniedError(
                "Access denied reading resume file from storage."
            ) from exc
        logger.error(
            "Failed to download file %s from bucket %s: %s",
            file_id,
            bucket_id,
            exc.message,
        )
        raise InternalError("Storage error retrieving PDF file.") from exc


def get_job(
    client: Client,
    database_id: str,
    job_id: str,
    expected_user_id: str,
) -> dict[str, Any]:
    """
    Fetch job opportunity metadata and verify caller ownership.

    Raises:
        JobNotFoundError: If job does not exist or user_id does not match caller.
        AccessDeniedError: If caller lacks permission to read the row.
    """
    databases = Databases(client)
    try:
        raw_doc = databases.get_document(database_id, "jobs", job_id)
    except AppwriteException as exc:
        if exc.code == 404:
            raise JobNotFoundError() from exc
        if exc.code in (401, 403):
            raise AccessDeniedError() from exc
        logger.error("Failed to read job document %s: %s", job_id, exc.message)
        raise InternalError("Database error reading job.") from exc

    doc = normalize_document(raw_doc)

    # Enforce explicit ownership check
    doc_user_id = doc.get("user_id")
    if doc_user_id != expected_user_id:
        logger.warning("Job ownership mismatch: document owner does not match caller.")
        raise JobNotFoundError()

    return doc


def get_job_requirements(
    client: Client,
    database_id: str,
    job_id: str,
) -> list[dict[str, Any]]:
    """
    Fetch structured requirements for a job.

    Returns:
        List of requirement document dicts.
    """
    databases = Databases(client)
    try:
        result = databases.list_documents(
            database_id,
            "job_requirements",
            queries=[
                Query.equal("job_id", job_id),
                Query.limit(100),
            ],
        )
        return normalize_document_list(result)
    except AppwriteException as exc:
        logger.error(
            "Failed to list job requirements for job %s: %s", job_id, exc.message
        )
        raise InternalError("Database error retrieving job requirements.") from exc


def update_resume_extraction_status(
    client: Client,
    database_id: str,
    resume_id: str,
    page_count: int,
    extraction_status: str,
) -> None:
    """Update page count and extraction status on the resume record."""
    databases = Databases(client)
    try:
        databases.update_document(
            database_id,
            "resumes",
            resume_id,
            data={
                "page_count": page_count,
                "extraction_status": extraction_status,
            },
        )
    except AppwriteException as exc:
        # Non-fatal metadata update failure; log warning
        logger.warning("Failed to update resume extraction status: %s", exc)


def _parse_iso_timestamp(value: Any) -> datetime | None:
    """Parse an Appwrite ISO-8601 timestamp string into an aware UTC datetime."""
    if not isinstance(value, str) or not value.strip():
        return None
    normalized = value.strip()
    if normalized.endswith("Z"):
        normalized = f"{normalized[:-1]}+00:00"
    try:
        parsed = datetime.fromisoformat(normalized)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=UTC)
    return parsed.astimezone(UTC)


def check_user_analysis_quota(
    client: Client,
    database_id: str,
    user_id: str,
    hourly_limit: int = 10,
    daily_limit: int = 30,
    exclude_analysis_id: str | None = None,
    now: datetime | None = None,
) -> None:
    """
    Enforce per-user hourly and daily CV analysis quotas against stored analyses rows.

    Excludes the current pre-created analysis record (so triggering a queued run does
    not double-count itself) and excludes prior quota rejections (`QUOTA_EXCEEDED`).

    Raises:
        QuotaExceededError: If hourly or daily quota is reached or exceeded.
        InternalError: If the quota check query fails unexpectedly.
    """
    current_time = now.astimezone(UTC) if now else datetime.now(UTC)
    one_hour_ago = current_time - timedelta(hours=1)
    one_day_ago = current_time - timedelta(hours=24)
    one_day_ago_iso = one_day_ago.isoformat().replace("+00:00", "Z")

    databases = Databases(client)
    hourly_count = 0
    daily_count = 0
    cursor_after: str | None = None
    page_size = 100

    try:
        while True:
            queries = [
                Query.equal("user_id", user_id),
                Query.greater_than_equal("$createdAt", one_day_ago_iso),
                Query.limit(page_size),
            ]
            if cursor_after:
                queries.append(Query.cursor_after(cursor_after))

            result = databases.list_documents(
                database_id,
                "analyses",
                queries=queries,
            )
            docs = normalize_document_list(result)
            if not docs:
                break

            for doc in docs:
                doc_id = str(doc.get("$id") or doc.get("id") or "")
                if exclude_analysis_id and doc_id == exclude_analysis_id:
                    continue
                if (
                    doc.get("status") == "failed"
                    and doc.get("error_code") == "QUOTA_EXCEEDED"
                ):
                    continue

                created_at = _parse_iso_timestamp(doc.get("$createdAt"))
                if created_at is None:
                    # Fallback if mocked or missing timestamp: count toward daily bucket safely
                    daily_count += 1
                    continue

                if created_at >= one_day_ago:
                    daily_count += 1
                if created_at >= one_hour_ago:
                    hourly_count += 1

            if hourly_count >= hourly_limit:
                raise QuotaExceededError(
                    f"Hourly analysis limit ({hourly_limit} per hour) reached. "
                    "Please try again later."
                )
            if daily_count >= daily_limit:
                raise QuotaExceededError(
                    f"Daily analysis limit ({daily_limit} per 24 hours) reached. "
                    "Please try again later."
                )

            if len(docs) < page_size:
                break
            last_id = str(docs[-1].get("$id") or docs[-1].get("id") or "")
            if not last_id or last_id == cursor_after:
                break
            cursor_after = last_id

    except QuotaExceededError:
        raise
    except AppwriteException as exc:
        logger.error("Failed to verify user analysis quota: %s", exc.message)
        raise InternalError("Database error verifying analysis quota.") from exc
