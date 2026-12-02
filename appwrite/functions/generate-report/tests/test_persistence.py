"""Unit tests for generate-report Storage upload & TablesDB persistence rollback."""

from __future__ import annotations

from unittest.mock import MagicMock, patch

import pytest
from appwrite.exception import AppwriteException

from src.exceptions import ReportPersistenceError
from src.persistence import upload_and_create_report


@patch("src.persistence.TablesDB")
@patch("src.persistence.Storage")
def test_upload_and_create_report_success(
    mock_storage_cls: MagicMock,
    mock_tables_cls: MagicMock,
) -> None:
    mock_storage = MagicMock()
    mock_storage.create_file.return_value = {"$id": "file_abc"}
    mock_storage_cls.return_value = mock_storage

    mock_tables = MagicMock()
    mock_tables_cls.return_value = mock_tables

    report_id, file_id = upload_and_create_report(
        server_client=MagicMock(),
        database_id="cvmatch",
        bucket_id="reports_bucket",
        user_id="user_1",
        analysis_id="ana_1",
        pdf_bytes=b"%PDF-1.4 sample",
        report_id="rep_1",
    )

    assert report_id == "rep_1"
    assert file_id == "file_abc"
    mock_storage.create_file.assert_called_once()
    storage_args = mock_storage.create_file.call_args.args
    storage_kwargs = mock_storage.create_file.call_args.kwargs
    assert storage_args[0] == "reports_bucket"
    assert storage_kwargs["permissions"] == [
        'read("user:user_1")',
        'update("user:user_1")',
        'delete("user:user_1")',
    ]

    mock_tables.create_row.assert_called_once()
    t_args = mock_tables.create_row.call_args.args
    t_kwargs = mock_tables.create_row.call_args.kwargs
    assert t_args[:3] == ("cvmatch", "reports", "rep_1")
    assert t_kwargs["data"] == {
        "user_id": "user_1",
        "analysis_id": "ana_1",
        "storage_file_id": "file_abc",
    }
    assert t_kwargs["permissions"] == [
        'read("user:user_1")',
        'update("user:user_1")',
        'delete("user:user_1")',
    ]


@patch("src.persistence.TablesDB")
@patch("src.persistence.Storage")
def test_upload_and_create_report_rolls_back_file_when_row_fails(
    mock_storage_cls: MagicMock,
    mock_tables_cls: MagicMock,
) -> None:
    mock_storage = MagicMock()
    mock_storage.create_file.return_value = {"$id": "file_orphan"}
    mock_storage_cls.return_value = mock_storage

    mock_tables = MagicMock()
    mock_tables.create_row.side_effect = AppwriteException(
        "DB down", 500, "general_unknown"
    )
    mock_tables_cls.return_value = mock_tables

    with pytest.raises(ReportPersistenceError):
        upload_and_create_report(
            server_client=MagicMock(),
            database_id="cvmatch",
            bucket_id="reports_bucket",
            user_id="user_1",
            analysis_id="ana_1",
            pdf_bytes=b"%PDF-1.4 sample",
            report_id="rep_1",
        )

    mock_storage.delete_file.assert_called_once_with("reports_bucket", "file_orphan")
