import test from 'node:test'
import assert from 'node:assert/strict'

import { AppwriteException, ExecutionMethod } from 'appwrite'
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
  buildReportDownloadUrl,
  buildSafeReportDownloadFilename,
  decodeReportPdfBase64,
  executeAuthenticatedReportDownload,
  executeReportGeneration,
  parseReportRow,
  resolveReportPdfBlob,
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

test('buildReportDownloadUrl constructs clean Appwrite Storage download URL without impersonateuserid', () => {
  const url = buildReportDownloadUrl(
    'https://fra.cloud.appwrite.io/v1/',
    'reports_bucket',
    'file_123',
    'proj_1',
  )
  assert.equal(
    url,
    'https://fra.cloud.appwrite.io/v1/storage/buckets/reports_bucket/files/file_123/download?project=proj_1',
  )
  assert.equal(url.includes('impersonateuserid'), false)
})

test('executeAuthenticatedReportDownload attaches X-Appwrite-JWT, X-Appwrite-Project, SDK headers, and X-Fallback-Cookies on clean URL', async () => {
  const fetchCalls: Array<{ url: string; init?: RequestInit }> = []
  const originalLocalStorageDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    'localStorage',
  )
  const store = new Map<string, string>([
    ['cookieFallback', JSON.stringify({ a_session_proj: 'tok123' })],
  ])
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, val: string) => {
        store.set(key, val)
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
      clear: () => {
        store.clear()
      },
      key: () => null,
      length: store.size,
    } satisfies Storage,
  })

  try {
    const blob = await executeAuthenticatedReportDownload({
      currentUserId: 'user_1',
      report: { userId: 'user_1', storageFileId: 'file_pdf_1' },
      downloadUrl:
        'https://fra.cloud.appwrite.io/v1/storage/buckets/b1/files/file_pdf_1/download?project=proj_1&impersonateuserid=',
      projectId: 'proj_1',
      createJwt: async () => 'jwt_tok_123',
      fetchFn: (async (input, init) => {
        fetchCalls.push({ url: String(input), init })
        return new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]), {
          status: 200,
          headers: { 'Content-Type': 'application/pdf' },
        })
      }) as typeof fetch,
    })

    assert.equal(fetchCalls.length, 1)
    assert.equal(
      fetchCalls[0]?.url,
      'https://fra.cloud.appwrite.io/v1/storage/buckets/b1/files/file_pdf_1/download?project=proj_1',
    )
    assert.equal(fetchCalls[0]?.init?.credentials, 'include')
    const sentHeaders = (fetchCalls[0]?.init?.headers ?? {}) as Record<string, string>
    assert.equal(sentHeaders['X-Appwrite-Project'], 'proj_1')
    assert.equal(sentHeaders['X-Appwrite-JWT'], 'jwt_tok_123')
    assert.equal(sentHeaders['X-Fallback-Cookies'], JSON.stringify({ a_session_proj: 'tok123' }))
    assert.equal(sentHeaders['x-sdk-name'], 'Web')
    assert.equal(sentHeaders['x-sdk-platform'], 'client')
    assert.equal(sentHeaders['x-sdk-language'], 'web')
    assert.ok(sentHeaders['x-sdk-version'])
    assert.equal(blob.type, 'application/pdf')
    assert.equal(blob.size, 8)
  } finally {
    if (originalLocalStorageDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalStorageDescriptor)
    } else {
      delete (globalThis as { localStorage?: Storage }).localStorage
    }
  }
})

test('executeAuthenticatedReportDownload forwards X-Appwrite-JWT via SDK Client.call arrayBuffer transport and maps errors', async () => {
  const sdkCalls: Array<{
    method: string
    url: string
    headers?: Record<string, string>
    responseType?: string
  }> = []

  const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34])
  const blob = await executeAuthenticatedReportDownload({
    currentUserId: 'user_1',
    report: { userId: 'user_1', storageFileId: 'file_pdf_1' },
    downloadUrl:
      'https://fra.cloud.appwrite.io/v1/storage/buckets/b1/files/file_pdf_1/download?project=proj_1&impersonateuserid=',
    projectId: 'proj_1',
    createJwt: async () => 'jwt_sdk_tok',
    sdkClient: {
      async call(method, url, headers, _params, responseType) {
        sdkCalls.push({
          method,
          url: url.toString(),
          headers: headers as Record<string, string>,
          responseType,
        })
        return pdfBytes.buffer
      },
    },
  })

  assert.equal(sdkCalls.length, 1)
  assert.equal(sdkCalls[0]?.method, 'get')
  assert.equal(
    sdkCalls[0]?.url,
    'https://fra.cloud.appwrite.io/v1/storage/buckets/b1/files/file_pdf_1/download?project=proj_1',
  )
  assert.equal(sdkCalls[0]?.headers?.['X-Appwrite-Project'], 'proj_1')
  assert.equal(sdkCalls[0]?.headers?.['X-Appwrite-JWT'], 'jwt_sdk_tok')
  assert.equal(sdkCalls[0]?.responseType, 'arrayBuffer')
  assert.equal(blob.type, 'application/pdf')
  assert.equal(blob.size, 8)

  await assert.rejects(
    () =>
      executeAuthenticatedReportDownload({
        currentUserId: 'user_1',
        report: { userId: 'user_1', storageFileId: 'file_pdf_1' },
        downloadUrl:
          'https://fra.cloud.appwrite.io/v1/storage/buckets/b1/files/file_pdf_1/download?project=proj_1',
        projectId: 'proj_1',
        createJwt: async () => 'jwt_sdk_tok',
        sdkClient: {
          async call() {
            throw new AppwriteException('Unauthorized', 401, 'user_unauthorized')
          },
        },
      }),
    DataAuthorizationError,
  )

  await assert.rejects(
    () =>
      executeAuthenticatedReportDownload({
        currentUserId: 'user_1',
        report: { userId: 'user_1', storageFileId: 'file_pdf_1' },
        downloadUrl:
          'https://fra.cloud.appwrite.io/v1/storage/buckets/b1/files/file_pdf_1/download?project=proj_1',
        projectId: 'proj_1',
        createJwt: async () => 'jwt_sdk_tok',
        sdkClient: {
          async call() {
            throw new AppwriteException('Invalid Origin. Register localhost', 403, 'forbidden')
          },
        },
      }),
    DataValidationError,
  )
})

test('executeAuthenticatedReportDownload rejects cross-user access, non-PDF bytes, 401/404 HTTP errors, and CORS/network TypeError safely', async () => {
  let fetchCalled = false
  await assert.rejects(
    () =>
      executeAuthenticatedReportDownload({
        currentUserId: 'user_1',
        report: { userId: 'user_2', storageFileId: 'file_1' },
        downloadUrl: 'https://example.com/download',
        projectId: 'proj_1',
        fetchFn: (async () => {
          fetchCalled = true
          return new Response()
        }) as typeof fetch,
      }),
    DataAuthorizationError,
  )
  assert.equal(fetchCalled, false)

  await assert.rejects(
    () =>
      executeAuthenticatedReportDownload({
        currentUserId: 'user_1',
        report: { userId: 'user_1', storageFileId: 'file_1' },
        downloadUrl: '',
        projectId: 'proj_1',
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
        fetchFn: (async () => new Response('', { status: 401 })) as typeof fetch,
      }),
    DataAuthorizationError,
  )

  await assert.rejects(
    () =>
      executeAuthenticatedReportDownload({
        currentUserId: 'user_1',
        report: { userId: 'user_1', storageFileId: 'file_1' },
        downloadUrl: 'https://example.com/download',
        projectId: 'proj_1',
        fetchFn: (async () => new Response('', { status: 404 })) as typeof fetch,
      }),
    DataNotFoundError,
  )

  await assert.rejects(
    () =>
      executeAuthenticatedReportDownload({
        currentUserId: 'user_1',
        report: { userId: 'user_1', storageFileId: 'file_1' },
        downloadUrl: 'https://fra.cloud.appwrite.io/v1/storage/buckets/b1/files/file_1/download?project=proj_1',
        projectId: 'proj_1',
        fetchFn: (async () => {
          throw new TypeError('Failed to fetch')
        }) as typeof fetch,
      }),
    (err: unknown) =>
      err instanceof DataValidationError &&
      !(err instanceof TypeError) &&
      err.message ===
        'Unable to download the generated PDF report. Please check your connection and try again.',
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

test('executeReportGeneration preserves pdfBase64 when returned by generate-report', async () => {
  const samplePdf = '%PDF-1.4\n1 0 obj\n<<>>\nendobj\n'
  const sampleBase64 = Buffer.from(samplePdf, 'ascii').toString('base64')
  const fnClient: ReportFunctionsClient = {
    async createExecution() {
      return {
        $id: 'exec_pdf_b64',
        status: 'completed',
        responseStatusCode: 200,
        responseBody: JSON.stringify({
          reportId: 'rep_b64_1',
          analysisId: 'ana_b64_1',
          storageFileId: 'file_b64_1',
          status: 'ready',
          reused: true,
          pdfBase64: sampleBase64,
        }),
      }
    },
  }

  const res = await executeReportGeneration('user_1', 'ana_b64_1', {
    fn: fnClient,
    functionId: 'fn_report',
  })
  assert.equal(res.pdfBase64, sampleBase64)
  assert.equal(res.reused, true)
})

test('decodeReportPdfBase64 and resolveReportPdfBlob decode inline PDF without calling Storage fetch', async () => {
  const samplePdf = '%PDF-1.4\n%%EOF\n'
  const sampleBase64 = Buffer.from(samplePdf, 'ascii').toString('base64')

  const directBlob = decodeReportPdfBase64(` ${sampleBase64}\n`)
  assert.equal(directBlob.type, 'application/pdf')
  assert.equal(await directBlob.text(), samplePdf)

  let networkCalled = false
  const resolvedBlob = await resolveReportPdfBlob({
    currentUserId: 'user_1',
    report: { userId: 'user_1', storageFileId: 'file_1' },
    pdfBase64: sampleBase64,
    sdkClient: {
      async call() {
        networkCalled = true
        throw new Error('should not call Storage SDK download when pdfBase64 is present')
      },
    },
    fetchFn: (async () => {
      networkCalled = true
      throw new Error('should not call fetch when pdfBase64 is present')
    }) as typeof fetch,
  })
  assert.equal(networkCalled, false)
  assert.equal(resolvedBlob.type, 'application/pdf')
  assert.equal(await resolvedBlob.text(), samplePdf)

  assert.throws(() => decodeReportPdfBase64(''), DataValidationError)
  assert.throws(() => decodeReportPdfBase64('not!valid!base64==='), DataValidationError)
  assert.throws(
    () => decodeReportPdfBase64(Buffer.from('{"error":"oops"}', 'utf8').toString('base64')),
    DataValidationError,
  )

  await assert.rejects(
    () =>
      resolveReportPdfBlob({
        currentUserId: 'user_other',
        report: { userId: 'user_1', storageFileId: 'file_1' },
        pdfBase64: sampleBase64,
      }),
    DataAuthorizationError,
  )
})
