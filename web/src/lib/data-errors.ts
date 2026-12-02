import { AppwriteException } from 'appwrite'

/**
 * Data-layer errors with messages that are safe to show in the UI. Raw
 * Appwrite responses and stack traces are never forwarded to components.
 */
export class DataConfigurationError extends Error {
  constructor(
    message = 'CV and job storage is not configured yet. Open the system check for setup steps.',
  ) {
    super(message)
    this.name = 'DataConfigurationError'
  }
}

export class DataAuthorizationError extends Error {
  constructor(message = 'You do not have access to that record.') {
    super(message)
    this.name = 'DataAuthorizationError'
  }
}

export class DataNotFoundError extends Error {
  constructor(message = 'That record could not be found. It may have been deleted.') {
    super(message)
    this.name = 'DataNotFoundError'
  }
}

export class DataValidationError extends Error {
  constructor(message = 'Some of the submitted details are not valid. Check the form and try again.') {
    super(message)
    this.name = 'DataValidationError'
  }
}

export class ResumeUploadError extends Error {
  constructor(
    message = 'The CV could not be uploaded. The private file upload or its record could not be completed.',
  ) {
    super(message)
    this.name = 'ResumeUploadError'
  }
}

export class ResumeDeleteIncompleteError extends Error {
  constructor() {
    super(
      'The private CV file was deleted, but its library record could not be removed. Retry the deletion to finish cleanup.',
    )
    this.name = 'ResumeDeleteIncompleteError'
  }
}

export class AnalysisTriggerError extends Error {
  readonly code: string

  constructor(code: string, message?: string) {
    super(message || getFunctionErrorMessage(code))
    this.name = 'AnalysisTriggerError'
    this.code = code
  }
}

export class AmbiguousTriggerError extends Error {
  readonly code = 'TRIGGER_AMBIGUOUS'
  readonly analysisId: string

  constructor(analysisId: string, message?: string) {
    super(
      message ||
        'The analysis was requested, but network confirmation could not be verified. Background processing may still be running. You can monitor this analysis or check your history.',
    )
    this.name = 'AmbiguousTriggerError'
    this.analysisId = analysisId
  }
}

export function isAmbiguousTriggerError(error: unknown): error is AmbiguousTriggerError {
  return (
    error instanceof AmbiguousTriggerError ||
    (error instanceof Error && error.name === 'AmbiguousTriggerError')
  )
}

export class DatabaseTableNotFoundError extends Error {
  readonly code = 'TABLE_NOT_FOUND'
  readonly tableId?: string

  constructor(tableId?: string, message?: string) {
    const defaultMsg = tableId
      ? `A required database table (${tableId}) was not found in Appwrite. Verify your table configuration in the Appwrite Console.`
      : 'A required Appwrite table was not found. Verify your table configuration in the Appwrite Console.'
    super(message || defaultMsg)
    this.name = 'DatabaseTableNotFoundError'
    this.tableId = tableId
  }
}

export function isDatabaseTableNotFoundError(error: unknown): error is DatabaseTableNotFoundError {
  return (
    error instanceof DatabaseTableNotFoundError ||
    (error instanceof Error && error.name === 'DatabaseTableNotFoundError')
  )
}

export const FUNCTION_ERROR_MESSAGES: Record<string, string> = {
  MISSING_RESUME_ID: 'Please select a CV before running an analysis.',
  MISSING_JOB_ID: 'Please select a job before running an analysis.',
  RESUME_NOT_FOUND: 'The selected CV could not be found or you do not have permission to access it.',
  JOB_NOT_FOUND: 'The selected job could not be found or you do not have permission to access it.',
  PDF_EXTRACTION_FAILED: 'Could not read text from the CV. Please ensure it is a valid, readable PDF.',
  PDF_TEXT_NOT_FOUND:
    'The uploaded PDF contains no extractable text. Scanned or image-only PDFs are not supported. Please upload a text-based PDF.',
  INVALID_FILE: 'The selected CV file is invalid or could not be processed as a PDF.',
  ACCESS_DENIED:
    'Authentication required or access to this CV or job was denied. Please check your permissions or sign in again.',
  AI_RATE_LIMIT:
    'The AI analysis service is temporarily busy due to rate limits. Please wait a few moments and try again.',
  QUOTA_EXCEEDED:
    'You have reached your CV analysis limit for now. Please wait before running another analysis.',
  AI_PROVIDER_ERROR:
    'The AI analysis service is temporarily unavailable. Please try again shortly.',
  ANALYSIS_VALIDATION_ERROR:
    'The analysis output could not be validated. Please retry running the analysis.',
  ANALYSIS_NOT_COMPLETED:
    'PDF reports are available only after the analysis has completed.',
  REPORT_GENERATION_FAILED:
    'Unable to generate the PDF compatibility report right now. Please try again.',
  REPORT_PERSISTENCE_FAILED:
    'The PDF report was generated but could not be saved. Please try again.',
  GEMINI_TIMEOUT: 'The AI analysis timed out. Please try again in a few moments.',
  GEMINI_ERROR: 'The AI analysis service is temporarily unavailable. Please try again.',
  ANALYSIS_NOT_FOUND: 'The analysis record was not found or you do not have permission to access it.',
  EXECUTION_TRIGGER_FAILED: 'Could not queue the analysis execution. Please check your connection and try again.',
  TRIGGER_AMBIGUOUS:
    'The analysis was requested, but network confirmation could not be verified. Background processing may still be running. You can monitor this analysis or check your history.',
  UNAUTHORIZED: 'Your session has expired. Please sign in again.',
  INTERNAL_ERROR: 'An unexpected error occurred during CV analysis. Please try again.',
}

export function getFunctionErrorMessage(errorCode: string | null | undefined): string {
  if (!errorCode) {
    return 'Analysis failed. Please try again.'
  }
  return FUNCTION_ERROR_MESSAGES[errorCode] ?? 'An error occurred during CV analysis. Please try again.'
}

const ROW_NOT_FOUND_TYPES = new Set(['row_not_found', 'document_not_found'])
const ROW_CONFLICT_TYPES = new Set(['row_already_exists', 'document_already_exists'])

export function isRowNotFoundError(error: unknown): boolean {
  return (
    error instanceof AppwriteException &&
    (ROW_NOT_FOUND_TYPES.has(error.type) || (error.code === 404 && error.type === ''))
  )
}

export function isRowConflictError(error: unknown): boolean {
  return (
    error instanceof AppwriteException &&
    (ROW_CONFLICT_TYPES.has(error.type) || error.code === 409)
  )
}

export function isFileNotFoundError(error: unknown): boolean {
  return error instanceof AppwriteException && error.type === 'storage_file_not_found'
}

const TABLE_NOT_FOUND_TYPES = new Set(['table_not_found', 'collection_not_found'])

export function isTableNotFoundError(error: unknown): boolean {
  return error instanceof AppwriteException && TABLE_NOT_FOUND_TYPES.has(error.type)
}

const friendlyMessagesByType: Record<string, string> = {
  row_not_found: 'That record could not be found. It may have been deleted.',
  document_not_found: 'That record could not be found. It may have been deleted.',
  row_already_exists: 'That record already exists.',
  document_already_exists: 'That record already exists.',
  row_invalid: 'Some of the submitted details are not valid. Check the form and try again.',
  document_invalid: 'Some of the submitted details are not valid. Check the form and try again.',
  database_not_found:
    'The configured Appwrite database was not found. Please verify your Appwrite database configuration.',
  table_not_found:
    'A required Appwrite table was not found. Please verify your table configuration in Appwrite Console.',
  collection_not_found:
    'A required Appwrite table or collection was not found. Please verify your table configuration in Appwrite Console.',
  storage_bucket_not_found:
    'The configured CV storage bucket was not found. Please verify your Appwrite storage configuration.',
  storage_file_not_found: 'The private CV file was not found. It may already have been deleted.',
  storage_file_type_unsupported: 'Only PDF files are accepted.',
  storage_invalid_file_type: 'Only PDF files are accepted.',
  storage_invalid_file_extension: 'Only files with a .pdf extension are accepted.',
  storage_invalid_file_size: 'The selected file is larger than the configured limit.',
  storage_file_size_exceeded: 'The selected file is larger than the configured limit.',
  storage_invalid_file: 'That file could not be accepted. Choose a valid PDF.',
  user_unauthorized:
    'You do not have access to that record, or your session has expired. Sign in again if needed.',
  user_session_not_found: 'Your session has expired. Please sign in again.',
  general_access_forbidden: 'You do not have permission to complete that request.',
  general_unauthorized_scope: 'You do not have permission to complete that request.',
  general_rate_limit_exceeded: 'Too many requests. Wait a moment and try again.',
}

/**
 * Convert Appwrite/network/storage failures into a single friendly message.
 * This function never returns the raw provider message.
 */
export function getDataErrorMessage(error: unknown): string {
  if (
    error instanceof DataConfigurationError ||
    error instanceof DataAuthorizationError ||
    error instanceof DataNotFoundError ||
    error instanceof DataValidationError ||
    error instanceof ResumeUploadError ||
    error instanceof ResumeDeleteIncompleteError ||
    error instanceof AnalysisTriggerError ||
    error instanceof AmbiguousTriggerError ||
    error instanceof DatabaseTableNotFoundError
  ) {
    return error.message
  }

  if (error instanceof AppwriteException) {
    const typeMessage = friendlyMessagesByType[error.type]
    if (typeMessage) {
      return typeMessage
    }

    if (error.code === 401) {
      return 'You do not have access to that record, or your session has expired. Sign in again if needed.'
    }

    if (error.code === 403) {
      return 'You do not have permission to access that record.'
    }

    if (error.code === 404) {
      return 'That record could not be found. It may have been deleted.'
    }

    if (error.code === 409) {
      return 'That record was changed elsewhere. Refresh the page and try again.'
    }

    if (error.code === 413) {
      return 'The selected file is larger than the configured limit.'
    }

    if (error.code === 429) {
      return 'Too many requests. Wait a moment and try again.'
    }

    if (error.code >= 500) {
      return 'The data service is temporarily unavailable. Please try again shortly.'
    }

    return 'We could not complete that request. Please try again.'
  }

  if (error instanceof TypeError) {
    return 'Unable to reach the data service. Check your connection and Appwrite configuration.'
  }

  return 'Something went wrong while completing that request. Please try again.'
}

export interface AnalysisErrorPresentation {
  heading: string
  fallbackMessage: string
  tone: 'warning' | 'danger'
}

function hasErrorName(error: unknown, name: string): boolean {
  return error instanceof Error && error.name === name
}

/**
 * Resolve an accurate UI heading, fallback copy, and severity tone for errors on
 * the analysis detail page so validation, authorization, and network failures are
 * never mislabeled as "Analysis Not Found".
 */
export function resolveAnalysisErrorPresentation(
  error: unknown,
  errorMessage: string | null | undefined,
): AnalysisErrorPresentation {
  const normalizedMessage = errorMessage?.trim() ?? ''

  if (
    isDatabaseTableNotFoundError(error) ||
    isTableNotFoundError(error) ||
    /\b(table|collection)\b/i.test(normalizedMessage)
  ) {
    return {
      heading: 'Database Table Not Found',
      fallbackMessage:
        'A required database table was not found in Appwrite. Please verify your table configuration.',
      tone: 'warning',
    }
  }

  if (error instanceof DataValidationError || hasErrorName(error, 'DataValidationError')) {
    return {
      heading: 'Unable to Load Analysis Data',
      fallbackMessage:
        'The analysis data returned by Appwrite was not in the expected format.',
      tone: 'danger',
    }
  }

  if (
    error instanceof DataAuthorizationError ||
    hasErrorName(error, 'DataAuthorizationError') ||
    (error instanceof AppwriteException && (error.code === 401 || error.code === 403))
  ) {
    return {
      heading: 'Access Denied',
      fallbackMessage: 'You do not have permission to view this CV analysis.',
      tone: 'danger',
    }
  }

  if (
    error instanceof DataNotFoundError ||
    hasErrorName(error, 'DataNotFoundError') ||
    isRowNotFoundError(error) ||
    (error instanceof AppwriteException && error.code === 404) ||
    (!error && !normalizedMessage) ||
    /could not be found|not found/i.test(normalizedMessage)
  ) {
    return {
      heading: 'Analysis Not Found',
      fallbackMessage:
        'The requested CV analysis could not be loaded or may have been deleted.',
      tone: 'danger',
    }
  }

  return {
    heading: 'Unable to Load Analysis',
    fallbackMessage: 'Something went wrong while loading this CV analysis. Please try again.',
    tone: 'danger',
  }
}
