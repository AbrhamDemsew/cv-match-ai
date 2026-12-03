import { Account, Functions, Query, Storage, TablesDB, type Models } from 'appwrite'
import { appwriteClient } from '../lib/appwrite'
import { environment } from '../lib/env'
import { DATA_LIST_LIMIT } from '../lib/data-constants'
import {
  TABLE_IDS,
  requireDatabaseId,
  requireReportFunctionId,
  requireReportsBucketId,
} from '../lib/data-config'
import {
  DataConfigurationError,
  DataNotFoundError,
  DatabaseTableNotFoundError,
  isFileNotFoundError,
  isRowNotFoundError,
  isTableNotFoundError,
} from '../lib/data-errors'
import {
  buildReportDownloadUrl,
  buildSafeReportDownloadFilename,
  executeReportGeneration,
  parseReportRow,
  resolveReportPdfBlob,
} from '../lib/report-actions'
import type { ReportRowData } from '../lib/validation/data'
import type { GenerateReportResult, Report } from '../types/data'

type ReportRow = Models.Row & ReportRowData

const tablesDB = appwriteClient ? new TablesDB(appwriteClient) : null
const storage = appwriteClient ? new Storage(appwriteClient) : null
const functions = appwriteClient ? new Functions(appwriteClient) : null
const account = appwriteClient ? new Account(appwriteClient) : null

function requireTablesDB(): TablesDB {
  requireDatabaseId()
  if (!tablesDB) {
    throw new DataConfigurationError()
  }
  return tablesDB
}

function requireStorage(): Storage {
  requireReportsBucketId()
  if (!storage) {
    throw new DataConfigurationError()
  }
  return storage
}

function requireFunctions(): Functions {
  requireReportFunctionId()
  if (!functions) {
    throw new DataConfigurationError()
  }
  return functions
}

function requireAccount(): Account {
  if (!account || !environment.projectId) {
    throw new DataConfigurationError()
  }
  return account
}

function triggerBrowserPdfDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob)
  try {
    const anchor = document.createElement('a')
    anchor.href = objectUrl
    anchor.download = filename
    anchor.rel = 'noopener noreferrer'
    anchor.style.display = 'none'
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
  }
}

export async function listReports(userId: string): Promise<Report[]> {
  const tables = requireTablesDB()
  const databaseId = requireDatabaseId()

  try {
    const result = await tables.listRows<ReportRow>({
      databaseId,
      tableId: TABLE_IDS.reports,
      queries: [
        Query.equal('user_id', userId),
        Query.orderDesc('$createdAt'),
        Query.limit(DATA_LIST_LIMIT),
      ],
    })
    return result.rows.map((row) => parseReportRow(row, userId))
  } catch (error) {
    if (isTableNotFoundError(error)) {
      throw new DatabaseTableNotFoundError(TABLE_IDS.reports)
    }
    throw error
  }
}

export async function getReport(userId: string, reportId: string): Promise<Report> {
  const tables = requireTablesDB()
  const databaseId = requireDatabaseId()

  try {
    const row = await tables.getRow<ReportRow>({
      databaseId,
      tableId: TABLE_IDS.reports,
      rowId: reportId,
    })
    return parseReportRow(row, userId)
  } catch (error) {
    if (isTableNotFoundError(error)) {
      throw new DatabaseTableNotFoundError(TABLE_IDS.reports)
    }
    if (isRowNotFoundError(error)) {
      throw new DataNotFoundError('That PDF report record could not be found.')
    }
    throw error
  }
}

export async function getReportByAnalysisId(
  userId: string,
  analysisId: string,
): Promise<Report | null> {
  const tables = requireTablesDB()
  const databaseId = requireDatabaseId()

  try {
    const result = await tables.listRows<ReportRow>({
      databaseId,
      tableId: TABLE_IDS.reports,
      queries: [
        Query.equal('user_id', userId),
        Query.equal('analysis_id', analysisId),
        Query.orderDesc('$createdAt'),
        Query.limit(1),
      ],
    })
    if (result.rows.length === 0) {
      return null
    }
    return parseReportRow(result.rows[0], userId)
  } catch (error) {
    if (isTableNotFoundError(error)) {
      throw new DatabaseTableNotFoundError(TABLE_IDS.reports)
    }
    throw error
  }
}

export async function generateReport(
  userId: string,
  analysisId: string,
  options: { regenerate?: boolean } = {},
): Promise<GenerateReportResult> {
  const fn = requireFunctions()
  const functionId = requireReportFunctionId()

  return executeReportGeneration(userId, analysisId, {
    fn,
    functionId,
    regenerate: options.regenerate,
  })
}

export async function downloadReportPdf(
  userId: string,
  report: Pick<Report, 'id' | 'userId' | 'storageFileId'>,
  jobTitle?: string | null,
  pdfBase64?: string | null,
): Promise<string> {
  let blob: Blob

  if (typeof pdfBase64 === 'string' && pdfBase64.trim().length > 0) {
    blob = await resolveReportPdfBlob({
      currentUserId: userId,
      report,
      pdfBase64,
    })
  } else {
    const bucketId = requireReportsBucketId()
    const authAccount = requireAccount()
    const endpoint = environment.endpoint
    const projectId = environment.projectId

    if (!appwriteClient || !endpoint || !projectId) {
      throw new DataConfigurationError()
    }

    const downloadUrl = buildReportDownloadUrl(
      endpoint,
      bucketId,
      report.storageFileId,
      projectId,
    )

    blob = await resolveReportPdfBlob({
      currentUserId: userId,
      report,
      downloadUrl,
      projectId,
      createJwt: async () => {
        const token = await authAccount.createJWT()
        return token.jwt
      },
      sdkClient: appwriteClient,
    })
  }

  const filename = buildSafeReportDownloadFilename(jobTitle, report.id)
  triggerBrowserPdfDownload(blob, filename)
  return filename
}

export async function deleteReport(userId: string, reportId: string): Promise<void> {
  const report = await getReport(userId, reportId)
  const fileStorage = requireStorage()
  const bucketId = requireReportsBucketId()
  const tables = requireTablesDB()
  const databaseId = requireDatabaseId()

  try {
    await fileStorage.deleteFile({
      bucketId,
      fileId: report.storageFileId,
    })
  } catch (error) {
    if (!isFileNotFoundError(error)) {
      throw error
    }
  }

  try {
    await tables.deleteRow({
      databaseId,
      tableId: TABLE_IDS.reports,
      rowId: report.id,
    })
  } catch (error) {
    if (!isRowNotFoundError(error)) {
      throw error
    }
  }
}
