import { Functions, Query, Storage, TablesDB, type Models } from 'appwrite'
import { appwriteClient } from '../lib/appwrite'
import { environment } from '../lib/env'
import { DATA_LIST_LIMIT, RECOMMENDATION_PRIORITY_ORDER } from '../lib/data-constants'
import {
  TABLE_IDS,
  requireAnalyzeFunctionId,
  requireDatabaseId,
} from '../lib/data-config'
import {
  DataAuthorizationError,
  DataConfigurationError,
  DataNotFoundError,
  DataValidationError,
  DatabaseTableNotFoundError,
  isFileNotFoundError,
  isRowNotFoundError,
  isTableNotFoundError,
} from '../lib/data-errors'
import { assertRecordOwnership } from '../lib/data-security'
import {
  analysisRowSchema,
  requirementMatchRowSchema,
  type AnalysisRowData,
  type RecommendationRowData,
  type ReportRowData,
  type RequirementMatchRowData,
} from '../lib/validation/data'
import {
  fetchAnalysisDetails,
  normalizeRecommendationPriority,
  parseRecommendationRow,
  type FetchAnalysisDetailsOptions,
} from '../lib/analysis-details'
import { getJobWithRequirements } from './jobs.service'
import { getResume } from './resumes.service'
import type {
  Analysis,
  AnalysisDetails,
  Recommendation,
  RequirementMatch,
} from '../types/data'

type AnalysisRow = Models.Row & AnalysisRowData
type RequirementMatchRow = Models.Row & RequirementMatchRowData
type RecommendationRow = Models.Row & RecommendationRowData
type ReportRow = Models.Row & ReportRowData

const tablesDB = appwriteClient ? new TablesDB(appwriteClient) : null
const functions = appwriteClient ? new Functions(appwriteClient) : null
const storage = appwriteClient ? new Storage(appwriteClient) : null

function requireTablesDB(): TablesDB {
  requireDatabaseId()
  if (!tablesDB) {
    throw new DataConfigurationError()
  }
  return tablesDB
}

function requireFunctions(): Functions {
  requireAnalyzeFunctionId()
  if (!functions) {
    throw new DataConfigurationError()
  }
  return functions
}

function parseAnalysisRow(row: AnalysisRow, currentUserId: string): Analysis {
  const parsed = analysisRowSchema.safeParse(row)
  if (!parsed.success) {
    throw new DataValidationError(
      'The analysis data returned by Appwrite was not in the expected format.',
    )
  }
  assertRecordOwnership(parsed.data.user_id, currentUserId)

  return {
    id: parsed.data.$id,
    userId: parsed.data.user_id,
    resumeId: parsed.data.resume_id,
    jobId: parsed.data.job_id,
    status: parsed.data.status,
    scoringVersion: parsed.data.scoring_version ?? '1.0',
    compatibilityScore: parsed.data.compatibility_score ?? null,
    atsScore: parsed.data.ats_score ?? null,
    requirementCoverage: parsed.data.requirement_coverage ?? null,
    modelId: parsed.data.model_id ?? null,
    errorCode: parsed.data.error_code ?? null,
    completedAt: parsed.data.completed_at ?? null,
    createdAt: parsed.data.$createdAt,
    updatedAt: parsed.data.$updatedAt,
  }
}

function parseRequirementMatchRow(
  row: RequirementMatchRow,
  expectedAnalysisId: string,
): RequirementMatch {
  const parsed = requirementMatchRowSchema.safeParse(row)
  if (!parsed.success) {
    throw new DataValidationError(
      'The requirement match data returned by Appwrite was not in the expected format.',
    )
  }
  if (parsed.data.analysis_id !== expectedAnalysisId) {
    throw new DataAuthorizationError('Requirement match parent mismatch.')
  }

  return {
    id: parsed.data.$id,
    analysisId: parsed.data.analysis_id,
    requirementId: parsed.data.requirement_id,
    status: parsed.data.status,
    matchScore: parsed.data.match_score,
    evidence: parsed.data.evidence ?? null,
    sourceSection: parsed.data.source_section ?? null,
    explanation: parsed.data.explanation ?? null,
    sourcePage: parsed.data.source_page ?? null,
    createdAt: parsed.data.$createdAt,
  }
}

export { normalizeRecommendationPriority, parseRecommendationRow }

import {
  executeAsyncAnalysisTrigger,
  isDefinitiveAppwriteRejection,
  type AsyncTriggerFunctionsClient,
  type AsyncTriggerTablesClient,
  type TriggerAnalysisOptions,
} from '../lib/analysis-trigger'
import {
  AmbiguousTriggerError,
  isAmbiguousTriggerError,
} from '../lib/data-errors'

export {
  executeAsyncAnalysisTrigger,
  isDefinitiveAppwriteRejection,
  AmbiguousTriggerError,
  isAmbiguousTriggerError,
  type AsyncTriggerFunctionsClient,
  type AsyncTriggerTablesClient,
  type TriggerAnalysisOptions,
}

/**
 * Trigger CV analysis by pre-creating the analysis record with 'processing' status
 * and queuing the analyze-cv Appwrite Function asynchronously (async: true).
 *
 * Enforces per-row owner permissions for the authenticated caller and separates
 * the Appwrite Execution ID from the returned Analysis Row ID.
 */
export async function triggerAnalysis(
  currentUserId: string,
  resumeId: string,
  jobId: string,
  options?: Partial<TriggerAnalysisOptions>,
): Promise<string> {
  const tables = options?.tables ?? requireTablesDB()
  const fn = options?.fn ?? requireFunctions()
  const functionId = options?.functionId ?? requireAnalyzeFunctionId()
  const databaseId = options?.databaseId ?? requireDatabaseId()

  return executeAsyncAnalysisTrigger(currentUserId, resumeId, jobId, {
    tables,
    fn,
    functionId,
    databaseId,
    generateId: options?.generateId,
  })
}

/**
 * List analyses belonging to the authenticated user.
 */
export async function listAnalyses(userId: string): Promise<Analysis[]> {
  const tables = requireTablesDB()

  const result = await tables.listRows<AnalysisRow>({
    databaseId: requireDatabaseId(),
    tableId: TABLE_IDS.analyses,
    queries: [
      Query.equal('user_id', userId),
      Query.orderDesc('$createdAt'),
      Query.limit(DATA_LIST_LIMIT),
    ],
  })

  return result.rows.map((row) => parseAnalysisRow(row, userId))
}

/**
 * Fetch a single analysis document and verify ownership.
 */
export async function getAnalysis(userId: string, analysisId: string): Promise<Analysis> {
  const tables = requireTablesDB()

  try {
    const row = await tables.getRow<AnalysisRow>({
      databaseId: requireDatabaseId(),
      tableId: TABLE_IDS.analyses,
      rowId: analysisId,
    })
    return parseAnalysisRow(row, userId)
  } catch (error) {
    if (isRowNotFoundError(error)) {
      throw new DataNotFoundError('The requested CV analysis could not be found or may have been deleted.')
    }
    if (isTableNotFoundError(error)) {
      throw new DatabaseTableNotFoundError(TABLE_IDS.analyses)
    }
    throw error
  }
}

/**
 * Fetch requirement matches for a given analysis, verifying parent ownership first.
 */
export async function getRequirementMatches(
  userId: string,
  analysisId: string,
): Promise<RequirementMatch[]> {
  // Ensure analysis exists and belongs to current user
  await getAnalysis(userId, analysisId)

  const tables = requireTablesDB()
  try {
    const result = await tables.listRows<RequirementMatchRow>({
      databaseId: requireDatabaseId(),
      tableId: TABLE_IDS.requirementMatches,
      queries: [
        Query.equal('analysis_id', analysisId),
        Query.limit(DATA_LIST_LIMIT),
      ],
    })

    return result.rows.map((row) => parseRequirementMatchRow(row, analysisId))
  } catch (error) {
    if (isTableNotFoundError(error)) {
      throw new DatabaseTableNotFoundError(TABLE_IDS.requirementMatches)
    }
    throw error
  }
}

/**
 * Fetch recommendations for a given analysis, sorted by priority (high > medium > low).
 */
export async function getRecommendations(
  userId: string,
  analysisId: string,
): Promise<Recommendation[]> {
  // Ensure analysis exists and belongs to current user
  await getAnalysis(userId, analysisId)

  const tables = requireTablesDB()
  try {
    const result = await tables.listRows<RecommendationRow>({
      databaseId: requireDatabaseId(),
      tableId: TABLE_IDS.recommendations,
      queries: [
        Query.equal('analysis_id', analysisId),
        Query.limit(DATA_LIST_LIMIT),
      ],
    })

    const items = result.rows.map((row) => parseRecommendationRow(row, analysisId))
    items.sort(
      (a, b) =>
        (RECOMMENDATION_PRIORITY_ORDER[a.priority] ?? 2) -
        (RECOMMENDATION_PRIORITY_ORDER[b.priority] ?? 2),
    )
    return items
  } catch (error) {
    if (isTableNotFoundError(error)) {
      throw new DatabaseTableNotFoundError(TABLE_IDS.recommendations)
    }
    throw error
  }
}

export type { FetchAnalysisDetailsOptions }

/**
 * Fetch complete analysis details including analysis, job with requirements, resume, matches, and recommendations.
 *
 * Short-circuits when status is 'processing' or 'failed' to return empty child collections without querying
 * requirement_matches or recommendations tables prematurely.
 */
export async function getAnalysisDetails(
  userId: string,
  analysisId: string,
  options?: Partial<FetchAnalysisDetailsOptions>,
): Promise<AnalysisDetails> {
  return fetchAnalysisDetails(userId, analysisId, {
    getAnalysisFn: options?.getAnalysisFn ?? getAnalysis,
    getJobFn: options?.getJobFn ?? getJobWithRequirements,
    getResumeFn: options?.getResumeFn ?? getResume,
    getRequirementMatchesFn: options?.getRequirementMatchesFn ?? getRequirementMatches,
    getRecommendationsFn: options?.getRecommendationsFn ?? getRecommendations,
  })
}

import {
  executeTransactionalAnalysisDeletion,
  type TransactionalTablesClient,
} from '../lib/analysis-deletion'

export {
  executeTransactionalAnalysisDeletion,
  type TransactionalTablesClient,
}


/**
 * Fetch report rows linked to an analysis gracefully so deletion still succeeds
 * even if the optional Phase 7 `reports` table has not been provisioned yet.
 */
async function listReportRowsForAnalysis(
  tables: TablesDB,
  databaseId: string,
  userId: string,
  analysisId: string,
): Promise<ReportRow[]> {
  try {
    const result = await tables.listRows<ReportRow>({
      databaseId,
      tableId: TABLE_IDS.reports,
      queries: [
        Query.equal('user_id', userId),
        Query.equal('analysis_id', analysisId),
        Query.limit(DATA_LIST_LIMIT),
      ],
    })
    return result.rows
  } catch (error) {
    if (isTableNotFoundError(error)) {
      return []
    }
    throw error
  }
}

/**
 * Delete an analysis record, any generated report files/rows, and its child matches
 * and recommendations atomically.
 */
export async function deleteAnalysis(userId: string, analysisId: string): Promise<void> {
  // Ownership verification
  await getAnalysis(userId, analysisId)

  const tables = requireTablesDB()
  const databaseId = requireDatabaseId()

  const [matchesResult, recsResult, reportRows] = await Promise.all([
    tables.listRows<RequirementMatchRow>({
      databaseId,
      tableId: TABLE_IDS.requirementMatches,
      queries: [Query.equal('analysis_id', analysisId), Query.limit(DATA_LIST_LIMIT)],
    }),
    tables.listRows<RecommendationRow>({
      databaseId,
      tableId: TABLE_IDS.recommendations,
      queries: [Query.equal('analysis_id', analysisId), Query.limit(DATA_LIST_LIMIT)],
    }),
    listReportRowsForAnalysis(tables, databaseId, userId, analysisId),
  ])

  if (reportRows.length > 0 && environment.reportsBucketId && storage) {
    for (const reportRow of reportRows) {
      assertRecordOwnership(reportRow.user_id, userId)
      try {
        await storage.deleteFile({
          bucketId: environment.reportsBucketId,
          fileId: reportRow.storage_file_id,
        })
      } catch (error) {
        if (!isFileNotFoundError(error)) {
          throw error
        }
      }
    }
  }

  const matchIds = matchesResult.rows.map((m) => m.$id)
  const recIds = recsResult.rows.map((r) => r.$id)
  const reportIds = reportRows.map((r) => r.$id)

  await executeTransactionalAnalysisDeletion(
    tables,
    databaseId,
    analysisId,
    matchIds,
    recIds,
    reportIds,
  )
}
