"""Unit tests for generate-report data queries and runtime imports."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from appwrite.exception import AppwriteException
from appwrite.models.row import Row
from src.data import (
    download_report_file,
    find_existing_reports,
    get_analysis,
    get_job_metadata,
    get_job_requirements,
    get_recommendations,
    get_requirement_matches,
    get_resume_metadata,
    report_file_exists,
)
from src.exceptions import AccessDeniedError, AnalysisNotFoundError


@patch("src.data.TablesDB")
def test_query_builders_use_real_appwrite_sdk_methods(
    mock_tables_cls: MagicMock,
) -> None:
    """Exercise query helpers with real appwrite.query.Query methods."""
    mock_tables = MagicMock()
    mock_tables.list_rows.return_value = {"rows": []}
    mock_tables_cls.return_value = mock_tables

    client = MagicMock()
    get_job_requirements(client, "cvmatch", "job_1")
    get_recommendations(client, "cvmatch", "ana_1")
    find_existing_reports(client, "cvmatch", "ana_1", "user_1")
    get_requirement_matches(client, "cvmatch", "ana_1")

    assert mock_tables.list_rows.call_count == 4

    reqs_queries = [
        json.loads(q) for q in mock_tables.list_rows.call_args_list[0].kwargs["queries"]
    ]
    assert reqs_queries == [
        {"method": "equal", "attribute": "job_id", "values": ["job_1"]},
        {"method": "orderAsc", "attribute": "$createdAt"},
        {"method": "limit", "values": [100]},
    ]

    recs_queries = [
        json.loads(q) for q in mock_tables.list_rows.call_args_list[1].kwargs["queries"]
    ]
    assert recs_queries == [
        {"method": "equal", "attribute": "analysis_id", "values": ["ana_1"]},
        {"method": "orderAsc", "attribute": "priority"},
        {"method": "limit", "values": [100]},
    ]

    reports_queries = [
        json.loads(q) for q in mock_tables.list_rows.call_args_list[2].kwargs["queries"]
    ]
    assert reports_queries == [
        {"method": "equal", "attribute": "analysis_id", "values": ["ana_1"]},
        {"method": "equal", "attribute": "user_id", "values": ["user_1"]},
        {"method": "orderDesc", "attribute": "$createdAt"},
        {"method": "limit", "values": [10]},
    ]

    matches_queries = [
        json.loads(q) for q in mock_tables.list_rows.call_args_list[3].kwargs["queries"]
    ]
    assert matches_queries == [
        {"method": "equal", "attribute": "analysis_id", "values": ["ana_1"]},
        {"method": "limit", "values": [100]},
    ]


@patch("src.data.TablesDB")
def test_get_analysis_and_metadata_enforce_ownership(
    mock_tables_cls: MagicMock,
) -> None:
    mock_tables = MagicMock()
    mock_tables_cls.return_value = mock_tables
    client = MagicMock()

    mock_tables.get_row.return_value = Row.with_data(
        {"$id": "ana_1", "user_id": "owner_1", "status": "completed"}
    )
    row = get_analysis(client, "cvmatch", "ana_1", "owner_1")
    assert row["$id"] == "ana_1"

    with pytest.raises(AccessDeniedError):
        get_analysis(client, "cvmatch", "ana_1", "other_user")

    mock_tables.get_row.side_effect = AppwriteException(
        "Not found", 404, "row_not_found"
    )
    with pytest.raises(AnalysisNotFoundError):
        get_analysis(client, "cvmatch", "ana_missing", "owner_1")

    assert get_resume_metadata(client, "cvmatch", "res_missing", "owner_1") is None
    assert get_job_metadata(client, "cvmatch", "job_missing", "owner_1") is None


@patch("src.data.Storage")
def test_report_file_exists_checks_storage(mock_storage_cls: MagicMock) -> None:
    mock_storage = MagicMock()
    mock_storage_cls.return_value = mock_storage
    client = MagicMock()

    mock_storage.get_file.return_value = {"$id": "file_1"}
    assert report_file_exists(client, "reports", "file_1") is True

    mock_storage.get_file.side_effect = AppwriteException(
        "Missing", 404, "storage_file_not_found"
    )
    assert report_file_exists(client, "reports", "file_missing") is False


@patch("src.data.Storage")
def test_download_report_file_validates_pdf_bytes(mock_storage_cls: MagicMock) -> None:
    mock_storage = MagicMock()
    mock_storage_cls.return_value = mock_storage
    client = MagicMock()

    mock_storage.get_file_download.return_value = b"%PDF-1.4 payload"
    assert download_report_file(client, "reports", "file_1") == b"%PDF-1.4 payload"

    mock_storage.get_file_download.return_value = b"not a pdf"
    assert download_report_file(client, "reports", "file_bad") is None

    mock_storage.get_file_download.side_effect = AppwriteException(
        "Missing", 404, "storage_file_not_found"
    )
    assert download_report_file(client, "reports", "file_missing") is None


def test_cvmatch_core_reports_and_main_import_without_pymupdf() -> None:
    """Verify vendored cvmatch_core.reports and src.main import cleanly when
    pymupdf/fitz are unavailable (simulating generate-report's runtime container).
    """
    fn_root = str(Path(__file__).resolve().parents[1])
    vendor_root = str(Path(fn_root) / "vendor")

    env = dict(os.environ)
    env["PYTHONPATH"] = f"{fn_root}{os.pathsep}{vendor_root}"

    script = (
        "import sys; "
        "sys.modules['pymupdf'] = None; "
        "sys.modules['fitz'] = None; "
        "import cvmatch_core; "
        "from cvmatch_core.reports import ( "
        "generate_report_pdf, build_category_breakdown_from_persisted); "
        "import src.main; "
        "assert 'pymupdf' not in cvmatch_core.__dict__; "
        "print('NO_PYMUPDF_IMPORT_OK')"
    )

    proc = subprocess.run(
        [sys.executable, "-c", script],
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, proc.stderr
    assert "NO_PYMUPDF_IMPORT_OK" in proc.stdout
