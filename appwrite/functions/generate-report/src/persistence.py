"""
Persistence layer for generate-report Appwrite Function.

Uploads PDF report bytes directly from memory to private Appwrite Storage
and creates `reports` metadata rows with owner-only permissions.
"""

from __future__ import annotations

import logging

from appwrite.client import Client
from appwrite.exception import AppwriteException
from appwrite.id import ID
from appwrite.input_file import InputFile
from appwrite.permission import Permission
from appwrite.role import Role
from appwrite.services.storage import Storage
from appwrite.services.tables_db import TablesDB

from src.exceptions import ReportPersistenceError

logger = logging.getLogger("generate_report.persistence")


def _get_owner_permissions(user_id: str) -> list[str]:
    user_role = Role.user(user_id)
    return [
        Permission.read(user_role),
        Permission.update(user_role),
        Permission.delete(user_role),
    ]


def delete_report_file(
    server_client: Client,
    bucket_id: str,
    storage_file_id: str,
) -> None:
    """Best-effort delete a PDF file from private reports Storage."""
    storage = Storage(server_client)
    try:
        storage.delete_file(bucket_id, storage_file_id)
    except AppwriteException as exc:
        if exc.code != 404:
            logger.warning(
                "Could not delete report storage file %s (code %s)",
                storage_file_id,
                exc.code,
            )


def delete_report_record(
    server_client: Client,
    database_id: str,
    report_id: str,
) -> None:
    """Best-effort delete a `reports` row from TablesDB."""
    tables = TablesDB(server_client)
    try:
        tables.delete_row(database_id, "reports", report_id)
    except AppwriteException as exc:
        if exc.code != 404:
            logger.warning(
                "Could not delete report row %s (code %s)",
                report_id,
                exc.code,
            )


def upload_and_create_report(
    server_client: Client,
    database_id: str,
    bucket_id: str,
    user_id: str,
    analysis_id: str,
    pdf_bytes: bytes,
    *,
    report_id: str | None = None,
) -> tuple[str, str]:
    """
    Upload PDF bytes to private Storage and persist the `reports` metadata row.

    Rolls back the uploaded Storage file if creating the `reports` metadata row fails.
    Returns (report_id, storage_file_id).
    """
    assigned_report_id = report_id or ID.unique()
    storage_file_id = ID.unique()
    permissions = _get_owner_permissions(user_id)

    storage = Storage(server_client)
    tables = TablesDB(server_client)

    safe_filename = f"cvmatch-report-{assigned_report_id}.pdf"
    input_file = InputFile.from_bytes(
        pdf_bytes,
        safe_filename,
        mime_type="application/pdf",
    )

    try:
        uploaded = storage.create_file(
            bucket_id,
            storage_file_id,
            input_file,
            permissions=permissions,
        )
        uploaded_file_id = getattr(uploaded, "id", None) or (
            uploaded.get("$id") if isinstance(uploaded, dict) else None
        )
        final_file_id = str(uploaded_file_id or storage_file_id)
    except AppwriteException as exc:
        logger.error(
            "Storage upload failed for report %s (code %s)",
            assigned_report_id,
            exc.code,
        )
        raise ReportPersistenceError() from exc

    try:
        tables.create_row(
            database_id,
            "reports",
            assigned_report_id,
            data={
                "user_id": user_id,
                "analysis_id": analysis_id,
                "storage_file_id": final_file_id,
            },
            permissions=permissions,
        )
    except AppwriteException as exc:
        logger.error(
            "TablesDB create_row failed for report %s (code %s); rolling back %s",
            assigned_report_id,
            exc.code,
            final_file_id,
        )
        delete_report_file(server_client, bucket_id, final_file_id)
        raise ReportPersistenceError() from exc

    return assigned_report_id, final_file_id
