import { ExecutionMethod } from 'appwrite'
import { TABLE_IDS } from './data-constants.ts'
import {
  DataAuthorizationError,
  DataConfigurationError,
  DataNotFoundError,
  DataValidationError,
  getFunctionErrorMessage,
} from './data-errors.ts'
import { assertRecordOwnership } from './data-security.ts'
import {
  generateReportResponseSchema,
  reportRowSchema,
} from './validation/data.ts'
import type { GenerateReportResult, Report } from '../types/data.ts'

export interface ReportFunctionsClient {
  createExecution: (params: {
    functionId: string
    body?: string
    async?: boolean
    xpath?: string
    method?: ExecutionMethod
  }) => Promise<{
    $id: string
    status: string
    responseStatusCode?: number
    responseBody?: string
    errors?: string
  }>
}

/**
 * Validate and map a raw `reports` table row to a narrow Report domain object.
 */
export function parseReportRow(row: unknown, currentUserId: string): Report {
  const parsed = reportRowSchema.safeParse(row)
  if (!parsed.success) {
    throw new DataValidationError(
      'The report metadata returned by Appwrite was not in the expected format.',
    )
  }

  assertRecordOwnership(parsed.data.user_id, currentUserId)

  return {
    id: parsed.data.$id,
    userId: parsed.data.user_id,
    analysisId: parsed.data.analysis_id,
    storageFileId: parsed.data.storage_file_id,
    createdAt: parsed.data.$createdAt,
  }
}

/**
 * Build a safe client download filename from job title and report ID/timestamp.
 */
export function buildSafeReportDownloadFilename(
  jobTitle?: string | null,
  reportId?: string | null,
): string {
  const rawSlug = (jobTitle ?? 'compatibility')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  const slug = rawSlug || 'compatibility'
  const suffix = (reportId ?? '').replace(/[^a-zA-Z0-9]/g, '').slice(-6)
  return suffix ? `cvmatch-report-${slug}-${suffix}.pdf` : `cvmatch-report-${slug}.pdf`
}

function parseErrorCodeFromBody(body: string | undefined): string | null {
  if (!body) {
    return null
  }
  try {
    const parsed = JSON.parse(body) as { error?: unknown }
    if (typeof parsed.error === 'string' && parsed.error.trim().length > 0) {
      return parsed.error.trim()
    }
  } catch {
    // Non-JSON response body
  }
  return null
}

/**
 * Execute the `generate-report` Appwrite Function synchronously and validate its payload.
 */
export async function executeReportGeneration(
  currentUserId: string,
  analysisId: string,
  options: {
    fn: ReportFunctionsClient
    functionId: string
    regenerate?: boolean
  },
): Promise<GenerateReportResult> {
  if (!currentUserId || !currentUserId.trim()) {
    throw new DataAuthorizationError('Sign in to generate a PDF report.')
  }
  if (!analysisId || !analysisId.trim()) {
    throw new DataValidationError('A completed analysis ID is required to generate a report.')
  }

  const execution = await options.fn.createExecution({
    functionId: options.functionId,
    body: JSON.stringify({
      analysisId: analysisId.trim(),
      regenerate: Boolean(options.regenerate),
    }),
    async: false,
    xpath: '/',
    method: ExecutionMethod.POST,
  })

  const statusCode = execution.responseStatusCode ?? 200
  const bodyErrorCode = parseErrorCodeFromBody(execution.responseBody)

  if (execution.status === 'failed' || statusCode >= 400 || bodyErrorCode) {
    const code = bodyErrorCode ?? 'REPORT_GENERATION_FAILED'
    if (statusCode === 401 || statusCode === 403 || code === 'ACCESS_DENIED') {
      throw new DataAuthorizationError(getFunctionErrorMessage(code))
    }
    if (statusCode === 404 || code === 'ANALYSIS_NOT_FOUND') {
      throw new DataNotFoundError('The requested CV analysis could not be found.')
    }
    throw new DataValidationError(getFunctionErrorMessage(code))
  }

  let parsedBody: unknown
  try {
    parsedBody = JSON.parse(execution.responseBody || '{}')
  } catch {
    throw new DataValidationError('The report generator returned an unreadable response.')
  }

  const validated = generateReportResponseSchema.safeParse(parsedBody)
  if (!validated.success || validated.data.analysisId !== analysisId.trim()) {
    throw new DataValidationError(
      'The report generator response did not match the expected format.',
    )
  }

  return validated.data
}

/**
 * Fetch a private report PDF using an authenticated short-lived Appwrite JWT header,
 * verify PDF content, and return a safe Blob without exposing public storage URLs.
 */
export async function executeAuthenticatedReportDownload(options: {
  currentUserId: string
  report: Pick<Report, 'userId' | 'storageFileId'>
  downloadUrl: string
  projectId: string
  createJwt: () => Promise<string>
  fetchFn?: typeof fetch
}): Promise<Blob> {
  assertRecordOwnership(options.report.userId, options.currentUserId)

  if (!options.downloadUrl || !options.projectId) {
    throw new DataConfigurationError('PDF report storage configuration is incomplete.')
  }

  const jwt = await options.createJwt()
  if (!jwt.trim()) {
    throw new DataAuthorizationError('Unable to verify your session to download this report.')
  }

  const fetchImpl = options.fetchFn ?? fetch
  const response = await fetchImpl(options.downloadUrl, {
    method: 'GET',
    credentials: 'include',
    headers: {
      'X-Appwrite-Project': options.projectId,
      'X-Appwrite-JWT': jwt,
    },
  })

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new DataAuthorizationError('You do not have permission to download this report.')
    }
    if (response.status === 404) {
      throw new DataNotFoundError(
        'The PDF report file was not found in storage. Generate the report again.',
      )
    }
    throw new DataValidationError(
      'Unable to download the PDF report right now. Please try again shortly.',
    )
  }

  const bytes = new Uint8Array(await response.arrayBuffer())
  if (
    bytes.length < 5 ||
    bytes[0] !== 0x25 || // %
    bytes[1] !== 0x50 || // P
    bytes[2] !== 0x44 || // D
    bytes[3] !== 0x46 || // F
    bytes[4] !== 0x2d // -
  ) {
    throw new DataValidationError('The downloaded file was not a valid PDF document.')
  }

  return new Blob([bytes], { type: 'application/pdf' })
}

export const REPORTS_TABLE_ID = TABLE_IDS.reports
