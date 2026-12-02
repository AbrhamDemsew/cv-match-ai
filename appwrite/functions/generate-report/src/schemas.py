"""Pydantic v2 request contract for the generate-report Function."""

from __future__ import annotations

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field


class ReportRequest(BaseModel):
    """Payload sent by authenticated client to generate a PDF report."""

    model_config = ConfigDict(populate_by_name=True)

    analysis_id: Annotated[
        str,
        Field(
            alias="analysisId",
            min_length=1,
            max_length=36,
            description="Completed Appwrite analyses row ID",
        ),
    ]
    regenerate: bool = Field(
        default=False,
        description="When True, renders a fresh PDF and replaces existing report(s)",
    )
