"""Safe exceptions for the generate-report Appwrite Function."""

from __future__ import annotations


class ReportFunctionError(Exception):
    """Base class for safe non-sensitive generate-report errors."""

    error_code: str = "INTERNAL_ERROR"
    status_code: int = 500
    safe_message: str = "An unexpected error occurred while generating the report."

    def __init__(self, message: str | None = None) -> None:
        super().__init__(message or self.safe_message)
        self.message = message or self.safe_message


class InvalidRequestError(ReportFunctionError):
    """Raised when the request payload is missing or invalid."""

    error_code = "INVALID_REQUEST"
    status_code = 400
    safe_message = "Invalid request payload. analysisId is required."


class AccessDeniedError(ReportFunctionError):
    """Raised when authentication or resource ownership fails."""

    error_code = "ACCESS_DENIED"
    status_code = 401
    safe_message = "Authentication required or access denied."


class AnalysisNotFoundError(ReportFunctionError):
    """Raised when the referenced analysis does not exist or is inaccessible."""

    error_code = "ANALYSIS_NOT_FOUND"
    status_code = 404
    safe_message = "The requested analysis record was not found."


class AnalysisNotCompletedError(ReportFunctionError):
    """Raised when report generation is requested before analysis completes."""

    error_code = "ANALYSIS_NOT_COMPLETED"
    status_code = 409
    safe_message = "PDF reports can only be generated for completed analyses."


class ReportGenerationError(ReportFunctionError):
    """Raised when PDF rendering fails."""

    error_code = "REPORT_GENERATION_FAILED"
    status_code = 500
    safe_message = "Unable to generate the PDF report at this time."


class ReportPersistenceError(ReportFunctionError):
    """Raised when storing the PDF or report metadata fails."""

    error_code = "REPORT_PERSISTENCE_FAILED"
    status_code = 500
    safe_message = "Unable to save the generated PDF report. Please try again."


class InternalError(ReportFunctionError):
    """Raised for unexpected server errors."""

    error_code = "INTERNAL_ERROR"
    status_code = 500
    safe_message = "An internal error occurred during report generation."
