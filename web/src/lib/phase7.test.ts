import test from 'node:test'
import assert from 'node:assert/strict'

import { ExecutionMethod } from 'appwrite'
import {
  executeTransactionalAnalysisDeletion,
  type TransactionalTablesClient,
} from './analysis-deletion.ts'
import { TABLE_IDS } from './data-constants.ts'
import {
  DataAuthorizationError,
  DataConfigurationError,
  DataNotFoundError,
  DataValidationError,
  FUNCTION_ERROR_MESSAGES,
  getFunctionErrorMessage,
} from './data-errors.ts'
import {
  buildSafeReportDownloadFilename,
  executeAuthenticatedReportDownload,
  executeReportGeneration,
  parseReportRow,
  type ReportFunctionsClient,
} from './report-actions.ts'
import { generateReportResponseSchema, reportRowSchema } from './validation/data.ts'

test('parseReportRow validates minimal Appwrite reports row and enforces ownership', () => {
  const row = {
    $id: 'rep_123',
    $createdAt: '2026-12-02T10:15:00.000Z',
    $updatedAt: '2026-12-02T10:15:00.000Z',
    user_id: 'user_abc',
    analysis_id: 'ana_456',
    storage_file_id: 'file_789',
  }

  assert.equal(reportRowSchema.safeParse(row).success, true)

  const parsed = parseReportRow(row, 'user_abc')
  assert.deepEqual(parsed, {
    id: 'rep_123',
    userId: 'user_abc',
    analysisId: 'ana_456',
    storageFileId: 'file_789',
    createdAt: '2026-12-02T10:15:00.000Z',
  })

  assert.throws(() => parseReportRow(row, 'user_other'), DataAuthorizationError)
  assert.throws(
    () => parseReportRow({ ...row, storage_file_id: '' }, 'user_abc'),
    DataValidationError,
  )
})

test('generateReportResponseSchema validates ready responses and rejects malformed payloads', () => {
  assert.equal(
    generateReportResponseSchema.safeParse({
      reportId: 'rep_1',
      analysisId: 'ana_1',
      storageFileId: 'file_1',
      status: 'ready',
      reused: false,
    }).success,
    true,
  )

  assert.equal(
    generateReportResponseSchema.safeParse({
      reportId: 'rep_1',
      analysisId: 'ana_1',
      storageFileId: '',
      status: 'failed',
      reused: false,
    }).success,
    false,
  )
})

test('buildSafeReportDownloadFilename sanitizes special characters and falls back safely', () => {
  assert.equal(
    buildSafeReportDownloadFilename('../../Senior Backend Engineer (Python)!', 'rep_12ab34cd'),
    'cvmatch-report-senior-backend-engineer-python-ab34cd.pdf',
  )
  assert.equal(
    buildSafeReportDownloadFilename('   !!!   ', null),
    'cvmatch-report-compatibility.pdf',
  )
})

test('executeReportGeneration invokes generate-report synchronously and validates result', async () => {
  const capturedCalls: Parameters<ReportFunctionsClient['createExecution']>[0][] = []
  const fn: ReportFunctionsClient = {
    async createExecution(params) {
      capturedCalls.push(params)
      return {
        $id: 'exec_1',
        status: 'completed',
        responseStatusCode: 201,
        responseBody: JSON.stringify({
          reportId: 'rep_101',
          analysisId: 'ana_101',
          storageFileId: 'file_101',
          status: 'ready',
          reused: false,
        }),
      }
    },
  }

  const result = await executeReportGeneration('user_1', 'ana_101', {
    fn,
    functionId: 'fn_generate_report',
    regenerate: true,
  })

  const capturedParams = capturedCalls[0]
  assert.equal(capturedParams?.functionId, 'fn_generate_report')
  assert.equal(capturedParams?.async, false)
  assert.equal(capturedParams?.method, ExecutionMethod.POST)
  assert.deepEqual(JSON.parse(capturedParams?.body ?? '{}'), {
    analysisId: 'ana_101',
    regenerate: true,
  })
  assert.deepEqual(result, {
    reportId: 'rep_101',
    analysisId: 'ana_101',
    storageFileId: 'file_101',
    status: 'ready',
    reused: false,
  })
})

test('executeReportGeneration maps error status codes and invalid payloads safely', async () => {
  const deniedClient: ReportFunctionsClient = {
    async createExecution() {
      return {
        $id: 'exec_denied',
        status: 'completed',
        responseStatusCode: 403,
        responseBody: JSON.stringify({ error: 'ACCESS_DENIED' }),
      }
    },
  }
  await assert.rejects(
    () =>
      executeReportGeneration('user_1', 'ana_1', {
        fn: deniedClient,
        functionId: 'fn_report',
      }),
    DataAuthorizationError,
  )

  const notFoundClient: ReportFunctionsClient = {
    async createExecution() {
      return {
        $id: 'exec_404',
        status: 'completed',
        responseStatusCode: 404,
        responseBody: JSON.stringify({ error: 'ANALYSIS_NOT_FOUND' }),
      }
    },
  }
  await assert.rejects(
    () =>
      executeReportGeneration('user_1', 'ana_1', {
        fn: notFoundClient,
        functionId: 'fn_report',
      }),
    DataNotFoundError,
  )

  const conflictClient: ReportFunctionsClient = {
    async createExecution() {
      return {
        $id: 'exec_409',
        status: 'completed',
        responseStatusCode: 409,
        responseBody: JSON.stringify({ error: 'ANALYSIS_NOT_COMPLETED' }),
      }
    },
  }
  await assert.rejects(
    () =>
      executeReportGeneration('user_1', 'ana_1', {
        fn: conflictClient,
        functionId: 'fn_report',
      }),
    (err: unknown) =>
      err instanceof DataValidationError &&
      err.message === FUNCTION_ERROR_MESSAGES.ANALYSIS_NOT_COMPLETED,
  )

  const mismatchClient: ReportFunctionsClient = {
    async createExecution() {
      return {
        $id: 'exec_bad',
        status: 'completed',
        responseStatusCode: 200,
        responseBody: JSON.stringify({
          reportId: 'rep_1',
          analysisId: 'other_analysis',
          storageFileId: 'file_1',
          status: 'ready',
          reused: true,
        }),
      }
    },
  }
  await assert.rejects(
    () =>
      executeReportGeneration('user_1', 'ana_1', {
        fn: mismatchClient,
        functionId: 'fn_report',
      }),
    DataValidationError,
  )

  await assert.rejects(
    () =>
      executeReportGeneration('', 'ana_1', {
        fn: deniedClient,
        functionId: 'fn_report',
      }),
    DataAuthorizationError,
  )
  await assert.rejects(
    () =>
      executeReportGeneration('user_1', '   ', {
        fn: deniedClient,
        functionId: 'fn_report',
      }),
    DataValidationError,
  )
})

test('executeAuthenticatedReportDownload verifies ownership, sends JWT, and validates %PDF- header', async () => {
  let receivedHeaders: Record<string, string> = {}
  let jwtCalled = false

  const blob = await executeAuthenticatedReportDownload({
    currentUserId: 'user_1',
    report: { userId: 'user_1', storageFileId: 'file_pdf_1' },
    downloadUrl: 'https://cloud.appwrite.io/v1/storage/buckets/b1/files/file_pdf_1/download',
    projectId: 'proj_1',
    createJwt: async () => {
      jwtCalled = true
      return 'jwt-token-value'
    },
    fetchFn: (async (_url, init) => {
      receivedHeaders = (init?.headers ?? {}) as Record<string, string>
      return new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]), {
        status: 200,
        headers: { 'Content-Type': 'application/pdf' },
      })
    }) as typeof fetch,
  })

  assert.equal(jwtCalled, true)
  assert.equal(receivedHeaders['X-Appwrite-Project'], 'proj_1')
  assert.equal(receivedHeaders['X-Appwrite-JWT'], 'jwt-token-value')
  assert.equal(blob.type, 'application/pdf')
  assert.equal(blob.size, 8)
})

test('executeAuthenticatedReportDownload rejects cross-user access, non-PDF bytes, and HTTP errors', async () => {
  let jwtCalled = false
  await assert.rejects(
    () =>
      executeAuthenticatedReportDownload({
        currentUserId: 'user_1',
        report: { userId: 'user_2', storageFileId: 'file_1' },
        downloadUrl: 'https://example.com/download',
        projectId: 'proj_1',
        createJwt: async () => {
          jwtCalled = true
          return 'jwt'
        },
      }),
    DataAuthorizationError,
  )
  assert.equal(jwtCalled, false)

  await assert.rejects(
    () =>
      executeAuthenticatedReportDownload({
        currentUserId: 'user_1',
        report: { userId: 'user_1', storageFileId: 'file_1' },
        downloadUrl: '',
        projectId: 'proj_1',
        createJwt: async () => 'jwt',
      }),
    DataConfigurationError,
  )

  await assert.rejects(
    () =>
      executeAuthenticatedReportDownload({
        currentUserId: 'user_1',
        report: { userId: 'user_1', storageFileId: 'file_1' },
        downloadUrl: 'https://example.com/download',
        projectId: 'proj_1',
        createJwt: async () => 'jwt',
        fetchFn: (async () => new Response('<html>error</html>', { status: 200 })) as typeof fetch,
      }),
    DataValidationError,
  )

  await assert.rejects(
    () =>
      executeAuthenticatedReportDownload({
        currentUserId: 'user_1',
        report: { userId: 'user_1', storageFileId: 'file_1' },
        downloadUrl: 'https://example.com/download',
        projectId: 'proj_1',
        createJwt: async () => 'jwt',
        fetchFn: (async () => new Response('', { status: 404 })) as typeof fetch,
      }),
    DataNotFoundError,
  )
})

test('executeTransactionalAnalysisDeletion removes linked report rows atomically and rolls back on failure', async () => {
  const deletedOps: Array<{ tableId: string; rowId: string; transactionId?: string }> = []
  let committed = false

  const successTables: TransactionalTablesClient = {
    async createTransaction() {
      return { $id: 'tx_1' }
    },
    async deleteRow({ tableId, rowId, transactionId }) {
      deletedOps.push({ tableId, rowId, transactionId })
    },
    async updateTransaction({ commit }) {
      committed = Boolean(commit)
    },
  }

  await executeTransactionalAnalysisDeletion(
    successTables,
    'cvmatch',
    'ana_1',
    ['m_1'],
    ['rec_1'],
    ['rep_1'],
  )

  assert.equal(committed, true)
  assert.deepEqual(deletedOps, [
    { tableId: TABLE_IDS.requirementMatches, rowId: 'm_1', transactionId: 'tx_1' },
    { tableId: TABLE_IDS.recommendations, rowId: 'rec_1', transactionId: 'tx_1' },
    { tableId: TABLE_IDS.reports, rowId: 'rep_1', transactionId: 'tx_1' },
    { tableId: TABLE_IDS.analyses, rowId: 'ana_1', transactionId: 'tx_1' },
  ])

  let rolledBack = false
  const failingTables: TransactionalTablesClient = {
    async createTransaction() {
      return { $id: 'tx_2' }
    },
    async deleteRow({ tableId }) {
      if (tableId === TABLE_IDS.reports) {
        throw new Error('report delete failure')
      }
    },
    async updateTransaction({ rollback }) {
      rolledBack = Boolean(rollback)
    },
  }

  await assert.rejects(
    () =>
      executeTransactionalAnalysisDeletion(
        failingTables,
        'cvmatch',
        'ana_1',
        ['m_1'],
        ['rec_1'],
        ['rep_1'],
      ),
    /report delete failure/,
  )
  assert.equal(rolledBack, true)
})

test('getFunctionErrorMessage exposes safe friendly copy for Phase 7 error codes', () => {
  assert.equal(getFunctionErrorMessage('QUOTA_EXCEEDED'), FUNCTION_ERROR_MESSAGES.QUOTA_EXCEEDED)
  assert.equal(
    getFunctionErrorMessage('ANALYSIS_NOT_COMPLETED'),
    FUNCTION_ERROR_MESSAGES.ANALYSIS_NOT_COMPLETED,
  )
  assert.equal(
    getFunctionErrorMessage('REPORT_GENERATION_FAILED'),
    FUNCTION_ERROR_MESSAGES.REPORT_GENERATION_FAILED,
  )
  assert.equal(
    getFunctionErrorMessage('REPORT_PERSISTENCE_FAILED'),
    FUNCTION_ERROR_MESSAGES.REPORT_PERSISTENCE_FAILED,
  )
})

test('executeReportGeneration handles empty and non-JSON responseBody across failed, 503, and 200 statuses without SyntaxError', async () => {
  const emptyFailedClient: ReportFunctionsClient = {
    async createExecution() {
      return {
        $id: 'exec_empty_failed',
        status: 'failed',
        responseStatusCode: 503,
        responseBody: '',
      }
    },
  }
  await assert.rejects(
    () =>
      executeReportGeneration('user_1', 'ana_1', {
        fn: emptyFailedClient,
        functionId: 'fn_report',
      }),
    (err: unknown) =>
      err instanceof DataValidationError &&
      !(err instanceof SyntaxError) &&
      err.message === FUNCTION_ERROR_MESSAGES.REPORT_GENERATION_FAILED,
  )

  const html503Client: ReportFunctionsClient = {
    async createExecution() {
      return {
        $id: 'exec_503_html',
        status: 'completed',
        responseStatusCode: 503,
        responseBody: '<html>503 Service Unavailable</html>',
      }
    },
  }
  await assert.rejects(
    () =>
      executeReportGeneration('user_1', 'ana_1', {
        fn: html503Client,
        functionId: 'fn_report',
      }),
    (err: unknown) =>
      err instanceof DataValidationError &&
      !(err instanceof SyntaxError) &&
      err.message === FUNCTION_ERROR_MESSAGES.REPORT_GENERATION_FAILED,
  )

  const nonJson200Client: ReportFunctionsClient = {
    async createExecution() {
      return {
        $id: 'exec_200_bad_json',
        status: 'completed',
        responseStatusCode: 200,
        responseBody: 'not valid json',
      }
    },
  }
  await assert.rejects(
    () =>
      executeReportGeneration('user_1', 'ana_1', {
        fn: nonJson200Client,
        functionId: 'fn_report',
      }),
    (err: unknown) =>
      err instanceof DataValidationError &&
      !(err instanceof SyntaxError) &&
      err.message === 'The report generator returned an unreadable response.',
  )
})
