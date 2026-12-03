import { AppwriteException, ExecutionMethod, type Client } from 'appwrite'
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
 * Build a clean Appwrite Storage file download URL without empty `impersonateuserid=` query params.
 */
export function buildReportDownloadUrl(
  endpoint: string,
  bucketId: string,
  fileId: string,
  projectId: string,
): string {
  const cleanEndpoint = endpoint.trim().replace(/\/+$/, '')
  if (!cleanEndpoint || !bucketId.trim() || !fileId.trim() || !projectId.trim()) {
    throw new DataConfigurationError('PDF report storage configuration is incomplete.')
  }
  return `${cleanEndpoint}/storage/buckets/${encodeURIComponent(bucketId.trim())}/files/${encodeURIComponent(fileId.trim())}/download?project=${encodeURIComponent(projectId.trim())}`
}

function normalizeStorageDownloadUrl(rawUrl: string, projectId: string): string {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.searchParams.get('impersonateuserid') === '') {
      parsed.searchParams.delete('impersonateuserid')
    }
    if (!parsed.searchParams.get('project')) {
      parsed.searchParams.set('project', projectId)
    }
    return parsed.toString()
  } catch {
    throw new DataConfigurationError('PDF report storage download URL is invalid.')
  }
}

function readCookieFallbackHeader(explicitFallback?: string | null): string | null {
  if (typeof explicitFallback === 'string') {
    const trimmed = explicitFallback.trim()
    return trimmed.length > 0 ? trimmed : null
  }
  if (typeof globalThis.localStorage !== 'undefined') {
    try {
      const stored = globalThis.localStorage.getItem('cookieFallback')
      return stored && stored.trim().length > 0 ? stored.trim() : null
    } catch {
      return null
    }
  }
  return null
}

function assertValidPdfBytes(bytes: Uint8Array): Blob {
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

  return new Blob(
    [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
    { type: 'application/pdf' },
  )
}

/**
 * Decode a base64-encoded PDF payload returned directly from `generate-report`,
 * validate the `%PDF-` signature, and wrap it as an `application/pdf` Blob.
 */
export function decodeReportPdfBase64(pdfBase64: string): Blob {
  const normalized = pdfBase64.replace(/\s+/g, '')
  if (!normalized) {
    throw new DataValidationError('The PDF report payload was empty.')
  }

  let binary: string
  try {
    binary = atob(normalized)
  } catch {
    throw new DataValidationError('The PDF report payload could not be decoded.')
  }

  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }

  return assertValidPdfBytes(bytes)
}

const APPWRITE_WEB_SDK_HEADERS: Record<string, string> = {
  'x-sdk-name': 'Web',
  'x-sdk-platform': 'client',
  'x-sdk-language': 'web',
  'x-sdk-version': '29.2.0',
  'X-Appwrite-Response-Format': '2.6.2',
}

/**
 * Fetch a private report PDF using Appwrite's authenticated session + short-lived JWT
 * transport (`X-Appwrite-JWT`, `X-Appwrite-Project`, `X-Fallback-Cookies`,
 * `credentials: 'include'`) on a clean Storage URL without `impersonateuserid=`,
 * verify PDF content, and return a safe Blob.
 */
export async function executeAuthenticatedReportDownload(options: {
  currentUserId: string
  report: Pick<Report, 'userId' | 'storageFileId'>
  downloadUrl: string
  projectId: string
  createJwt?: () => Promise<string>
  sdkClient?: Pick<Client, 'call'> | null
  cookieFallback?: string | null
  fetchFn?: typeof fetch
}): Promise<Blob> {
  assertRecordOwnership(options.report.userId, options.currentUserId)

  if (!options.downloadUrl || !options.projectId) {
    throw new DataConfigurationError('PDF report storage configuration is incomplete.')
  }

  const cleanDownloadUrl = normalizeStorageDownloadUrl(
    options.downloadUrl,
    options.projectId,
  )

  let jwt: string | null = null
  if (options.createJwt) {
    const token = await options.createJwt()
    if (!token.trim()) {
      throw new DataAuthorizationError('Unable to verify your session to download this report.')
    }
    jwt = token.trim()
  }

  const requestHeaders: Record<string, string> = {
    'X-Appwrite-Project': options.projectId,
  }
  if (jwt) {
    requestHeaders['X-Appwrite-JWT'] = jwt
  }

  if (options.sdkClient && !options.fetchFn) {
    let rawBuffer: unknown
    try {
      rawBuffer = await options.sdkClient.call(
        'get',
        new URL(cleanDownloadUrl),
        requestHeaders,
        {},
        'arrayBuffer',
      )
    } catch (error) {
      if (error instanceof AppwriteException) {
        if (error.message.startsWith('Invalid Origin')) {
          throw new DataValidationError(
            'Unable to download the generated PDF report. Please check your connection and try again.',
          )
        }
        if (error.code === 401 || error.code === 403) {
          throw new DataAuthorizationError('You do not have permission to download this report.')
        }
        if (error.code === 404) {
          throw new DataNotFoundError(
            'The PDF report file was not found in storage. Generate the report again.',
          )
        }
        throw new DataValidationError(
          'Unable to download the PDF report right now. Please try again shortly.',
        )
      }
      throw new DataValidationError(
        'Unable to download the generated PDF report. Please check your connection and try again.',
      )
    }

    if (!(rawBuffer instanceof ArrayBuffer)) {
      throw new DataValidationError('The downloaded file was not a valid PDF document.')
    }
    return assertValidPdfBytes(new Uint8Array(rawBuffer))
  }

  const fallbackCookie = readCookieFallbackHeader(options.cookieFallback)
  const headers: Record<string, string> = {
    ...APPWRITE_WEB_SDK_HEADERS,
    ...requestHeaders,
  }
  if (fallbackCookie) {
    headers['X-Fallback-Cookies'] = fallbackCookie
  }

  const fetchImpl = options.fetchFn ?? fetch
  let response: Response
  try {
    response = await fetchImpl(cleanDownloadUrl, {
      method: 'GET',
      credentials: 'include',
      headers,
    })
  } catch {
    throw new DataValidationError(
      'Unable to download the generated PDF report. Please check your connection and try again.',
    )
  }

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

  const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
  if (contentType.includes('application/json')) {
    throw new DataValidationError('The downloaded file was not a valid PDF document.')
  }

  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(await response.arrayBuffer())
  } catch {
    throw new DataValidationError(
      'Unable to download the generated PDF report. Please check your connection and try again.',
    )
  }

  return assertValidPdfBytes(bytes)
}

/**
 * Resolve a report PDF Blob directly from `pdfBase64` when provided by
 * `generate-report`, falling back to authenticated Storage download only when
 * the inline payload is absent.
 */
export async function resolveReportPdfBlob(options: {
  currentUserId: string
  report: Pick<Report, 'userId' | 'storageFileId'>
  pdfBase64?: string | null
  downloadUrl?: string
  projectId?: string
  createJwt?: () => Promise<string>
  sdkClient?: Pick<Client, 'call'> | null
  cookieFallback?: string | null
  fetchFn?: typeof fetch
}): Promise<Blob> {
  assertRecordOwnership(options.report.userId, options.currentUserId)

  if (typeof options.pdfBase64 === 'string' && options.pdfBase64.trim().length > 0) {
    return decodeReportPdfBase64(options.pdfBase64)
  }

  return executeAuthenticatedReportDownload({
    currentUserId: options.currentUserId,
    report: options.report,
    downloadUrl: options.downloadUrl ?? '',
    projectId: options.projectId ?? '',
    createJwt: options.createJwt,
    sdkClient: options.sdkClient,
    cookieFallback: options.cookieFallback,
    fetchFn: options.fetchFn,
  })
}

export const REPORTS_TABLE_ID = TABLE_IDS.reports
