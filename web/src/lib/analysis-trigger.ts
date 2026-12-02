import { AppwriteException, ExecutionMethod, ID } from 'appwrite'
import { buildOwnerPermissions } from './appwrite-permissions.ts'
import { TABLE_IDS } from './data-constants.ts'
import {
  AmbiguousTriggerError,
  AnalysisTriggerError,
  DataAuthorizationError,
} from './data-errors.ts'

export interface AsyncTriggerTablesClient {
  createRow: (params: any) => Promise<unknown>
  updateRow: (params: any) => Promise<unknown>
}

export interface AsyncTriggerFunctionsClient {
  createExecution: (params: any) => Promise<{ $id: string; status: string; errors?: string }>
}

export interface TriggerAnalysisOptions {
  tables: AsyncTriggerTablesClient
  fn: AsyncTriggerFunctionsClient
  functionId: string
  databaseId: string
  generateId?: () => string
}

/**
 * Determine if an error represents a definitive synchronous rejection from Appwrite.
 *
 * A definitive rejection means Appwrite's API server received the request and actively
 * rejected queuing the execution with a 4xx client error (e.g. 400 Bad Request,
 * 401 Unauthorized, 403 Forbidden, 404 Function Not Found, 429 Rate Limit).
 *
 * Non-definitive (ambiguous) failures include network drops (TypeError / Failed to fetch),
 * client/gateway timeouts (504, AbortError), or 5xx server errors where the request
 * may have reached the server and queued in the background before the connection dropped.
 */
export function isDefinitiveAppwriteRejection(error: unknown): boolean {
  if (error instanceof AppwriteException) {
    return error.code >= 400 && error.code < 500
  }
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code: unknown }).code
    if (typeof code === 'number') {
      return code >= 400 && code < 500
    }
  }
  return false
}

/**
 * Execute asynchronous CV analysis trigger by pre-creating the analysis row
 * with status 'processing' and queuing the Appwrite Function with async: true.
 *
 * Enforces per-row owner permissions for the authenticated caller and separates
 * the Appwrite Execution ID from the returned Analysis Row ID.
 */
export async function executeAsyncAnalysisTrigger(
  currentUserId: string,
  resumeId: string,
  jobId: string,
  options: TriggerAnalysisOptions,
): Promise<string> {
  if (!currentUserId || !currentUserId.trim()) {
    throw new DataAuthorizationError('An authenticated user is required to start an analysis.')
  }
  if (!resumeId || !resumeId.trim()) {
    throw new AnalysisTriggerError('MISSING_RESUME_ID')
  }
  if (!jobId || !jobId.trim()) {
    throw new AnalysisTriggerError('MISSING_JOB_ID')
  }

  const { tables, fn, functionId, databaseId, generateId } = options
  const analysisId = generateId ? generateId() : ID.unique()
  const permissions = buildOwnerPermissions(currentUserId)

  // 1. Pre-create the analyses record with status 'processing'
  await tables.createRow({
    databaseId,
    tableId: TABLE_IDS.analyses,
    rowId: analysisId,
    data: {
      user_id: currentUserId,
      resume_id: resumeId,
      job_id: jobId,
      status: 'processing',
      scoring_version: '1.0',
    },
    permissions,
  })

  // 2. Queue asynchronous function execution (async: true)
  let execution: { $id: string; status: string; errors?: string }
  try {
    execution = await fn.createExecution({
      functionId,
      body: JSON.stringify({ analysisId, resumeId, jobId }),
      async: true,
      xpath: '/',
      method: ExecutionMethod.POST,
    })
  } catch (err) {
    // Check if Appwrite definitively rejected the execution before acceptance (e.g. 400, 401, 403, 404, 429)
    if (isDefinitiveAppwriteRejection(err)) {
      // Confirmed rejection: safe to mark row as failed
      await tables
        .updateRow({
          databaseId,
          tableId: TABLE_IDS.analyses,
          rowId: analysisId,
          data: {
            status: 'failed',
            error_code: 'EXECUTION_TRIGGER_FAILED',
            completed_at: new Date().toISOString(),
          },
          permissions,
        })
        .catch(() => {
          // Best effort update
        })

      throw new AnalysisTriggerError(
        'EXECUTION_TRIGGER_FAILED',
        err instanceof Error ? err.message : 'Appwrite rejected the analysis execution request.',
      )
    }

    // Ambiguous failure: network timeout, connection reset, lost response, 5xx gateway timeout.
    // The execution may have been accepted and queued on Appwrite Cloud.
    // DO NOT mark the row failed. Preserve analysisId and inform the user.
    throw new AmbiguousTriggerError(
      analysisId,
      'The analysis request was sent, but network confirmation could not be verified. Background processing may still be underway on the server.',
    )
  }

  // 3. Check for explicit execution status failure returned by Appwrite
  if (execution.status === 'failed') {
    await tables
      .updateRow({
        databaseId,
        tableId: TABLE_IDS.analyses,
        rowId: analysisId,
        data: {
          status: 'failed',
          error_code: 'EXECUTION_TRIGGER_FAILED',
          completed_at: new Date().toISOString(),
        },
        permissions,
      })
      .catch(() => {
        // Best effort update
      })

    throw new AnalysisTriggerError(
      'EXECUTION_TRIGGER_FAILED',
      execution.errors || 'The analysis execution could not be queued.',
    )
  }

  // Return the analysis document ID (NOT the execution ID)
  return analysisId
}
