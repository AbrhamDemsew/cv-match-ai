import test from 'node:test'
import assert from 'node:assert/strict'

import {
  normalizeMatchScore,
  resolveCategory,
  reconstructCategoryScores,
  pyRound,
} from './scoring-client.ts'
import { getAtsTier } from './data-constants.ts'
import {
  AnalysisTriggerError,
  FUNCTION_ERROR_MESSAGES,
  getFunctionErrorMessage,
} from './data-errors.ts'
import {
  analysisRowSchema,
  requirementMatchRowSchema,
  recommendationRowSchema,
} from './validation/data.ts'
import {
  executeTransactionalAnalysisDeletion,
  type TransactionalTablesClient,
} from './analysis-deletion.ts'
import {
  isResumeEligibleForAnalysis,
  filterEligibleResumes,
  resolvePreselectedResume,
} from './resume-file.ts'
import {
  executeAsyncAnalysisTrigger,
  type AsyncTriggerFunctionsClient,
  type AsyncTriggerTablesClient,
} from './analysis-trigger.ts'
import {
  AmbiguousTriggerError,
  DataAuthorizationError,
  DataConfigurationError,
  DataNotFoundError,
  DataValidationError,
  DatabaseTableNotFoundError,
  isDatabaseTableNotFoundError,
  isTableNotFoundError,
  getDataErrorMessage,
  resolveAnalysisErrorPresentation,
} from './data-errors.ts'
import { AppwriteException } from 'appwrite'
import {
  fetchAnalysisDetails,
  normalizeRecommendationPriority,
  parseRecommendationRow,
} from './analysis-details.ts'
import {
  isNonTransientPollingError,
  resolvePollingInterval,
} from './analysis-polling.ts'
import type {
  Analysis,
  JobWithRequirements,
  Recommendation,
  RequirementMatch,
  Resume,
} from '../types/data.ts'

test('pyRound implements banker’s rounding matching Python 3 round()', () => {
  // Round half to even
  assert.equal(pyRound(11.25, 1), 11.2)
  assert.equal(pyRound(11.35, 1), 11.4)
  assert.equal(pyRound(2.5, 0), 2)
  assert.equal(pyRound(3.5, 0), 4)
  assert.equal(pyRound(40.0, 1), 40.0)
})

test('normalizeMatchScore maps statuses authoritatively', () => {
  assert.equal(normalizeMatchScore('matched'), 1.0)
  assert.equal(normalizeMatchScore('partially_matched'), 0.5)
  assert.equal(normalizeMatchScore('not_demonstrated'), 0.0)
  assert.equal(normalizeMatchScore('explicitly_missing'), 0.0)
  assert.equal(normalizeMatchScore('unknown'), 0.0)
})

test('resolveCategory normalizes database aliases to standard categories', () => {
  assert.equal(resolveCategory('required_skill'), 'required_technical_skills')
  assert.equal(resolveCategory('experience'), 'relevant_experience')
  assert.equal(resolveCategory('education'), 'education_qualifications')
  assert.equal(resolveCategory('projects'), 'relevant_projects')
  assert.equal(resolveCategory('responsibility'), 'responsibilities_alignment')
  assert.equal(resolveCategory('preferred_skill'), 'preferred_skills')
  assert.equal(resolveCategory('other'), 'relevant_projects')
  assert.equal(resolveCategory(''), 'required_technical_skills')
  assert.equal(resolveCategory(null), 'required_technical_skills')
})

test('reconstructCategoryScores with 0 requirements returns 0 score and marks job sparse', () => {
  const result = reconstructCategoryScores([], [])
  assert.equal(result.overallScore, 0.0)
  assert.equal(result.requirementCoverage, 0.0)
  assert.equal(result.totalEvaluableWeight, 0.0)
  assert.equal(result.isSparseJob, true)
  assert.equal(result.missingCategories.length, 6)
  assert.equal(result.categoryScores.length, 6)
  for (const cs of result.categoryScores) {
    assert.equal(cs.achieved, 0.0)
    assert.equal(cs.isActive, false)
  }
})

test('reconstructCategoryScores single category does not inflate to 100', () => {
  const reqs = [
    { id: 'r1', category: 'required_skill' as const, weight: 1.0 },
    { id: 'r2', category: 'required_skill' as const, weight: 1.0 },
  ]
  const matches = [
    { requirementId: 'r1', status: 'matched' as const },
    { requirementId: 'r2', status: 'matched' as const },
  ]
  const result = reconstructCategoryScores(reqs, matches)
  // Base weight 30.0 is preserved; does NOT inflate to 100
  assert.equal(result.overallScore, 30.0)
  assert.equal(result.requirementCoverage, 1.0)
  assert.equal(result.totalEvaluableWeight, 30.0)
  assert.equal(result.isSparseJob, true)
  assert.equal(result.missingCategories.length, 5)

  const skills = result.categoryScores.find((c) => c.category === 'required_technical_skills')
  assert.ok(skills)
  assert.equal(skills.achieved, 30.0)
  assert.equal(skills.maxPossible, 30.0)
})

test('reconstructCategoryScores calculates two categories matching Python test', () => {
  const reqs = [
    { id: 'r1', category: 'required_skill' as const, weight: 1.0 },
    { id: 'r2', category: 'experience' as const, weight: 1.0 },
  ]
  const matches = [
    { requirementId: 'r1', status: 'matched' as const },
    { requirementId: 'r2', status: 'partially_matched' as const },
  ]
  const result = reconstructCategoryScores(reqs, matches)
  // Skills: 30.0, Experience: 10.0 -> total 40.0
  assert.equal(result.overallScore, 40.0)
  assert.equal(result.totalEvaluableWeight, 50.0)
  assert.equal(result.isSparseJob, true)
  assert.equal(result.requirementCoverage, 0.75)
  assert.equal(result.missingCategories.length, 4)
})

test('reconstructCategoryScores calculates all six categories matching Python test', () => {
  const categories: [string, string][] = [
    ['r1', 'required_technical_skills'],
    ['r2', 'relevant_experience'],
    ['r3', 'education_qualifications'],
    ['r4', 'relevant_projects'],
    ['r5', 'responsibilities_alignment'],
    ['r6', 'preferred_skills'],
  ]
  const reqs = categories.map(([id, cat]) => ({ id, category: cat as any, weight: 1.0 }))
  const matches = categories.map(([id]) => ({ requirementId: id, status: 'matched' as const }))

  const result = reconstructCategoryScores(reqs, matches)
  assert.equal(result.overallScore, 100.0)
  assert.equal(result.totalEvaluableWeight, 100.0)
  assert.equal(result.isSparseJob, false)
  assert.equal(result.missingCategories.length, 0)
  assert.equal(result.requirementCoverage, 1.0)
  assert.equal(result.counts.matched, 6)
})

test('reconstructCategoryScores handles partial and not demonstrated with Python rounding', () => {
  const reqs = [
    { id: 'r1', category: 'required_skill' as const, weight: 1.0 },
    { id: 'r2', category: 'required_skill' as const, weight: 1.0 },
    { id: 'r3', category: 'required_skill' as const, weight: 1.0 },
    { id: 'r4', category: 'required_skill' as const, weight: 1.0 },
  ]
  const matches = [
    { requirementId: 'r1', status: 'matched' as const },
    { requirementId: 'r2', status: 'partially_matched' as const },
    { requirementId: 'r3', status: 'not_demonstrated' as const },
    { requirementId: 'r4', status: 'explicitly_missing' as const },
  ]
  const result = reconstructCategoryScores(reqs, matches)
  // Ratio: (1.0 + 0.5 + 0.0 + 0.0) / 4 = 0.375
  // Achieved: pyRound(0.375 * 30.0, 2) = 11.25 -> overall pyRound(11.25, 1) = 11.2
  assert.equal(result.overallScore, 11.2)
  assert.equal(result.requirementCoverage, 0.375)
  assert.equal(result.counts.matched, 1)
  assert.equal(result.counts.partiallyMatched, 1)
  assert.equal(result.counts.notDemonstrated, 1)
  assert.equal(result.counts.explicitlyMissing, 1)
})

test('getAtsTier classifies scores into correct tiers', () => {
  assert.equal(getAtsTier(95).label, 'High')
  assert.equal(getAtsTier(80).label, 'High')
  assert.equal(getAtsTier(79.9).label, 'Moderate')
  assert.equal(getAtsTier(60).label, 'Moderate')
  assert.equal(getAtsTier(59.9).label, 'Needs Improvement')
  assert.equal(getAtsTier(0).label, 'Needs Improvement')
  assert.equal(getAtsTier(null).label, 'Needs Improvement')
  assert.equal(getAtsTier(undefined).label, 'Needs Improvement')
})

test('FUNCTION_ERROR_MESSAGES provides safe messages for all known function error codes', () => {
  const codes = [
    'MISSING_RESUME_ID',
    'MISSING_JOB_ID',
    'RESUME_NOT_FOUND',
    'JOB_NOT_FOUND',
    'PDF_EXTRACTION_FAILED',
    'PDF_TEXT_NOT_FOUND',
    'INVALID_FILE',
    'ACCESS_DENIED',
    'AI_RATE_LIMIT',
    'AI_PROVIDER_ERROR',
    'ANALYSIS_VALIDATION_ERROR',
    'GEMINI_TIMEOUT',
    'GEMINI_ERROR',
    'UNAUTHORIZED',
    'INTERNAL_ERROR',
  ]
  for (const code of codes) {
    const msg = getFunctionErrorMessage(code)
    assert.ok(msg.length > 10, `Expected safe message for code: ${code}`)
    assert.notEqual(msg, code)
  }

  // Unknown code fallback
  const fallback = getFunctionErrorMessage('RANDOM_UNKNOWN_CODE')
  assert.ok(fallback.includes('error occurred'))

  // AnalysisTriggerError uses mapped message
  const err = new AnalysisTriggerError('GEMINI_TIMEOUT')
  assert.equal(err.code, 'GEMINI_TIMEOUT')
  assert.equal(err.message, FUNCTION_ERROR_MESSAGES.GEMINI_TIMEOUT)
})

test('analysisRowSchema validates Appwrite analyses row format', () => {
  const valid = {
    $id: 'analysis-123',
    $createdAt: '2026-11-19T12:00:00Z',
    $updatedAt: '2026-11-19T12:00:00Z',
    user_id: 'user-456',
    resume_id: 'resume-789',
    job_id: 'job-101',
    status: 'completed',
    scoring_version: '1.0',
    compatibility_score: 85.5,
    ats_score: 92.0,
    requirement_coverage: 0.88,
    model_id: 'gemini-2.5-flash',
    error_code: null,
    completed_at: '2026-11-19T12:01:00Z',
  }
  const parsed = analysisRowSchema.safeParse(valid)
  assert.ok(parsed.success)
  assert.equal(parsed.data.compatibility_score, 85.5)

  // Rejects invalid status
  const invalid = { ...valid, status: 'unknown_status' }
  assert.equal(analysisRowSchema.safeParse(invalid).success, false)
})

test('requirementMatchRowSchema validates Appwrite requirement_matches row format', () => {
  const valid = {
    $id: 'match-1',
    $createdAt: '2026-11-19T12:00:00Z',
    $updatedAt: '2026-11-19T12:00:00Z',
    analysis_id: 'analysis-123',
    requirement_id: 'req-456',
    status: 'matched',
    match_score: 1.0,
    evidence: '5 years React experience demonstrated',
    source_section: 'Experience',
    explanation: 'Candidate demonstrated strong match',
    source_page: 2,
  }
  const parsed = requirementMatchRowSchema.safeParse(valid)
  assert.ok(parsed.success)
  assert.equal(parsed.data.match_score, 1.0)
})

test('recommendationRowSchema validates Appwrite recommendations row format', () => {
  const baseRow = {
    $id: 'rec-1',
    $createdAt: '2026-11-19T12:00:00Z',
    $updatedAt: '2026-11-19T12:00:00Z',
    analysis_id: 'analysis-123',
    category: 'ats',
    priority: 'high' as string | number,
    title: 'Standardize Section Headings',
    description: 'Use standard headings like Experience and Education',
    suggested_action: 'Rename Work History to Experience',
  }

  // Accepts legacy string enum values (exact and case-insensitive)
  for (const strPriority of ['high', 'medium', 'low', 'HIGH', ' Medium ']) {
    const parsed = recommendationRowSchema.safeParse({ ...baseRow, priority: strPriority })
    assert.ok(parsed.success, `Expected string priority ${strPriority} to validate`)
  }

  // Accepts backend integer priorities 1..5
  for (const intPriority of [1, 2, 3, 4, 5]) {
    const parsed = recommendationRowSchema.safeParse({ ...baseRow, priority: intPriority })
    assert.ok(parsed.success, `Expected integer priority ${intPriority} to validate`)
    assert.equal(parsed.data.priority, intPriority)
  }

  // Rejects out-of-range integers, floats, and unknown strings
  for (const badPriority of [0, 6, -1, 1.5, 'urgent', '', null, undefined]) {
    const parsed = recommendationRowSchema.safeParse({ ...baseRow, priority: badPriority })
    assert.equal(parsed.success, false, `Expected invalid priority ${String(badPriority)} to fail`)
  }
})

test('parseRecommendationRow normalizes integer 1..5 and string priorities and empty suggested_action', () => {
  const baseRow = {
    $id: 'rec-1',
    $createdAt: '2026-11-19T12:00:00Z',
    $updatedAt: '2026-11-19T12:00:00Z',
    analysis_id: 'analysis-123',
    category: 'skills',
    title: 'Quantify Backend Scale',
    description: 'Add throughput and latency metrics to work history.',
    suggested_action: 'Include QPS figures',
  }

  // 1 is highest priority (1-2 -> high, 3 -> medium, 4-5 -> low)
  const expectedMapping: Array<[number | string, 'high' | 'medium' | 'low']> = [
    [1, 'high'],
    [2, 'high'],
    [3, 'medium'],
    [4, 'low'],
    [5, 'low'],
    ['high', 'high'],
    ['medium', 'medium'],
    ['low', 'low'],
    ['HIGH', 'high'],
  ]

  for (const [rawPriority, expected] of expectedMapping) {
    assert.equal(normalizeRecommendationPriority(rawPriority), expected)
    const rec = parseRecommendationRow({ ...baseRow, priority: rawPriority }, 'analysis-123')
    assert.equal(rec.priority, expected)
    assert.equal(rec.suggestedAction, 'Include QPS figures')
  }

  // Empty and whitespace-only suggested_action normalize to null
  assert.equal(
    parseRecommendationRow({ ...baseRow, priority: 1, suggested_action: '' }, 'analysis-123')
      .suggestedAction,
    null,
  )
  assert.equal(
    parseRecommendationRow({ ...baseRow, priority: 2, suggested_action: '   ' }, 'analysis-123')
      .suggestedAction,
    null,
  )
  assert.equal(
    parseRecommendationRow({ ...baseRow, priority: 3, suggested_action: null }, 'analysis-123')
      .suggestedAction,
    null,
  )

  // Rejects invalid priority via DataValidationError
  assert.throws(
    () => parseRecommendationRow({ ...baseRow, priority: 6 }, 'analysis-123'),
    (err: unknown) => err instanceof DataValidationError,
  )
  assert.throws(
    () => parseRecommendationRow({ ...baseRow, priority: 'urgent' }, 'analysis-123'),
    (err: unknown) => err instanceof DataValidationError,
  )
})

test('backend error-code mappings return specific actionable messages for Phase 6 error codes', () => {
  const specificMappings: Record<string, string> = {
    ACCESS_DENIED:
      'Authentication required or access to this CV or job was denied. Please check your permissions or sign in again.',
    PDF_TEXT_NOT_FOUND:
      'The uploaded PDF contains no extractable text. Scanned or image-only PDFs are not supported. Please upload a text-based PDF.',
    AI_RATE_LIMIT:
      'The AI analysis service is temporarily busy due to rate limits. Please wait a few moments and try again.',
    AI_PROVIDER_ERROR:
      'The AI analysis service is temporarily unavailable. Please try again shortly.',
    ANALYSIS_VALIDATION_ERROR:
      'The analysis output could not be validated. Please retry running the analysis.',
  }

  for (const [code, expectedMessage] of Object.entries(specificMappings)) {
    assert.equal(getFunctionErrorMessage(code), expectedMessage)
    const err = new AnalysisTriggerError(code)
    assert.equal(err.code, code)
    assert.equal(err.message, expectedMessage)
  }
})

test('isResumeEligibleForAnalysis allows completed and pending CVs and rejects invalid statuses', () => {
  // Completed CV is eligible
  assert.equal(isResumeEligibleForAnalysis({ extractionStatus: 'completed' }), true)

  // Pending CV is eligible (will be extracted by backend analyze-cv during execution)
  assert.equal(isResumeEligibleForAnalysis({ extractionStatus: 'pending' }), true)

  // Processing CV is ineligible
  assert.equal(isResumeEligibleForAnalysis({ extractionStatus: 'processing' }), false)

  // Failed CV is ineligible
  assert.equal(isResumeEligibleForAnalysis({ extractionStatus: 'failed' }), false)

  // Missing or unknown status is ineligible
  assert.equal(isResumeEligibleForAnalysis({ extractionStatus: 'unknown' }), false)
  assert.equal(isResumeEligibleForAnalysis({ extractionStatus: 'invalid_status' }), false)
  assert.equal(isResumeEligibleForAnalysis({ extractionStatus: '' }), false)
  assert.equal(isResumeEligibleForAnalysis({ extractionStatus: null }), false)
  assert.equal(isResumeEligibleForAnalysis({ extractionStatus: undefined }), false)
  assert.equal(isResumeEligibleForAnalysis({}), false)
  assert.equal(isResumeEligibleForAnalysis(null), false)
  assert.equal(isResumeEligibleForAnalysis(undefined), false)
})

test('filterEligibleResumes retains completed and pending CVs while rejecting others', () => {
  const resumes = [
    { id: '1', originalFilename: 'cv1.pdf', extractionStatus: 'completed' },
    { id: '2', originalFilename: 'cv2.pdf', extractionStatus: 'pending' },
    { id: '3', originalFilename: 'cv3.pdf', extractionStatus: 'processing' },
    { id: '4', originalFilename: 'cv4.pdf', extractionStatus: 'failed' },
    { id: '5', originalFilename: 'cv5.pdf', extractionStatus: 'completed' },
    { id: '6', originalFilename: 'cv6.pdf', extractionStatus: null },
    { id: '7', originalFilename: 'cv7.pdf', extractionStatus: 'unknown' },
  ]

  const eligible = filterEligibleResumes(resumes)
  assert.equal(eligible.length, 3)
  assert.deepEqual(
    eligible.map((r) => r.id),
    ['1', '2', '5'],
  )

  // Empty when none eligible
  const noneEligible = filterEligibleResumes([
    { id: '3', extractionStatus: 'processing' },
    { id: '4', extractionStatus: 'failed' },
    { id: '6', extractionStatus: null },
    { id: '7', extractionStatus: 'unknown' },
  ])
  assert.deepEqual(noneEligible, [])
})

test('resolvePreselectedResume handles pending, completed, and blocked statuses safely', () => {
  const resumes = [
    { id: 'cv-pending', originalFilename: 'pending.pdf', extractionStatus: 'pending' },
    { id: 'cv-completed', originalFilename: 'completed.pdf', extractionStatus: 'completed' },
    { id: 'cv-processing', originalFilename: 'processing.pdf', extractionStatus: 'processing' },
    { id: 'cv-failed', originalFilename: 'failed.pdf', extractionStatus: 'failed' },
    { id: 'cv-unknown', originalFilename: 'unknown.pdf', extractionStatus: 'corrupted_state' },
    { id: 'cv-no-status', originalFilename: 'no-status.pdf', extractionStatus: null },
  ]

  // URL preselection of pending CV works
  const pendingRes = resolvePreselectedResume(resumes, 'cv-pending')
  assert.equal(pendingRes.selectedResumeId, 'cv-pending')
  assert.equal(pendingRes.ineligibleResume, null)

  // URL preselection of completed CV works
  const completedRes = resolvePreselectedResume(resumes, 'cv-completed')
  assert.equal(completedRes.selectedResumeId, 'cv-completed')
  assert.equal(completedRes.ineligibleResume, null)

  // URL preselection of processing CV remains blocked
  const processingRes = resolvePreselectedResume(resumes, 'cv-processing')
  assert.equal(processingRes.selectedResumeId, '')
  assert.equal(processingRes.ineligibleResume?.id, 'cv-processing')
  assert.equal(processingRes.ineligibleResume?.extractionStatus, 'processing')

  // URL preselection of failed CV remains blocked
  const failedRes = resolvePreselectedResume(resumes, 'cv-failed')
  assert.equal(failedRes.selectedResumeId, '')
  assert.equal(failedRes.ineligibleResume?.id, 'cv-failed')
  assert.equal(failedRes.ineligibleResume?.extractionStatus, 'failed')

  // URL preselection of unknown-status CV remains blocked
  const unknownRes = resolvePreselectedResume(resumes, 'cv-unknown')
  assert.equal(unknownRes.selectedResumeId, '')
  assert.equal(unknownRes.ineligibleResume?.id, 'cv-unknown')

  // URL preselection of null-status CV remains blocked
  const noStatusRes = resolvePreselectedResume(resumes, 'cv-no-status')
  assert.equal(noStatusRes.selectedResumeId, '')
  assert.equal(noStatusRes.ineligibleResume?.id, 'cv-no-status')

  // Empty or non-existent preselected ID
  const emptyRes = resolvePreselectedResume(resumes, '')
  assert.equal(emptyRes.selectedResumeId, '')
  assert.equal(emptyRes.ineligibleResume, null)

  const nonExistentRes = resolvePreselectedResume(resumes, 'non-existent-id')
  assert.equal(nonExistentRes.selectedResumeId, '')
  assert.equal(nonExistentRes.ineligibleResume, null)
})

interface MockDeleteCall {
  method: string
  params: any
}

function createMockTables(options?: {
  failOnMatchId?: string
  failOnRecId?: string
  failOnParent?: boolean
  failOnCommit?: boolean
}) {
  const calls: MockDeleteCall[] = []
  const client: TransactionalTablesClient = {
    async createTransaction(params) {
      calls.push({ method: 'createTransaction', params })
      return { $id: 'tx-123' }
    },
    async deleteRow(params) {
      calls.push({ method: 'deleteRow', params })
      if (options?.failOnMatchId && params.rowId === options.failOnMatchId) {
        throw new Error(`Failed to delete match ${params.rowId}`)
      }
      if (options?.failOnRecId && params.rowId === options.failOnRecId) {
        throw new Error(`Failed to delete recommendation ${params.rowId}`)
      }
      if (options?.failOnParent && params.tableId === 'analyses') {
        throw new Error(`Failed to delete parent analysis ${params.rowId}`)
      }
      return { ok: true }
    },
    async updateTransaction(params) {
      calls.push({ method: 'updateTransaction', params })
      if (options?.failOnCommit && params.commit) {
        throw new Error('Transaction commit failed: conflict or expired')
      }
      return { ok: true }
    },
  }
  return { client, calls }
}

test('executeTransactionalAnalysisDeletion deletes matches, recs, and analysis atomically on success', async () => {
  const { client, calls } = createMockTables()
  const matchIds = ['match-1', 'match-2']
  const recIds = ['rec-1']
  const analysisId = 'analysis-999'
  const databaseId = 'db-main'

  await executeTransactionalAnalysisDeletion(client, databaseId, analysisId, matchIds, recIds)

  // Verify sequence: createTransaction -> deleteRow(m1) -> deleteRow(m2) -> deleteRow(r1) -> deleteRow(parent) -> commit
  assert.equal(calls[0].method, 'createTransaction')

  const deleteCalls = calls.filter((c) => c.method === 'deleteRow')
  assert.equal(deleteCalls.length, 4)

  assert.deepEqual(deleteCalls[0].params, {
    databaseId,
    tableId: 'requirement_matches',
    rowId: 'match-1',
    transactionId: 'tx-123',
  })
  assert.deepEqual(deleteCalls[1].params, {
    databaseId,
    tableId: 'requirement_matches',
    rowId: 'match-2',
    transactionId: 'tx-123',
  })
  assert.deepEqual(deleteCalls[2].params, {
    databaseId,
    tableId: 'recommendations',
    rowId: 'rec-1',
    transactionId: 'tx-123',
  })
  assert.deepEqual(deleteCalls[3].params, {
    databaseId,
    tableId: 'analyses',
    rowId: 'analysis-999',
    transactionId: 'tx-123',
  })

  // Verify committed
  const commitCall = calls.find((c) => c.method === 'updateTransaction' && c.params?.commit === true)
  assert.ok(commitCall)
  assert.deepEqual(commitCall.params, {
    transactionId: 'tx-123',
    commit: true,
    rollback: false,
  })

  // No rollback on success
  const rollbackCall = calls.find((c) => c.method === 'updateTransaction' && c.params?.rollback === true)
  assert.equal(rollbackCall, undefined)
})

test('executeTransactionalAnalysisDeletion aborts and rolls back when match deletion fails', async () => {
  const { client, calls } = createMockTables({ failOnMatchId: 'match-2' })
  const matchIds = ['match-1', 'match-2']
  const recIds = ['rec-1']
  const analysisId = 'analysis-999'

  await assert.rejects(
    () => executeTransactionalAnalysisDeletion(client, 'db-main', analysisId, matchIds, recIds),
    /Failed to delete match match-2/,
  )

  // Verify rollback was invoked
  const rollbackCall = calls.find((c) => c.method === 'updateTransaction' && c.params?.rollback === true)
  assert.ok(rollbackCall)
  assert.deepEqual(rollbackCall.params, {
    transactionId: 'tx-123',
    rollback: true,
    commit: false,
  })

  // Verify parent analysis deletion and commit were never reached
  assert.equal(calls.some((c) => c.params?.tableId === 'analyses'), false)
  assert.equal(calls.some((c) => c.params?.commit === true), false)
})

test('executeTransactionalAnalysisDeletion aborts and rolls back when recommendation deletion fails', async () => {
  const { client, calls } = createMockTables({ failOnRecId: 'rec-1' })
  const matchIds = ['match-1']
  const recIds = ['rec-1']
  const analysisId = 'analysis-999'

  await assert.rejects(
    () => executeTransactionalAnalysisDeletion(client, 'db-main', analysisId, matchIds, recIds),
    /Failed to delete recommendation rec-1/,
  )

  // Verify rollback was invoked
  const rollbackCall = calls.find((c) => c.method === 'updateTransaction' && c.params?.rollback === true)
  assert.ok(rollbackCall)

  // Verify parent analysis deletion was never reached
  assert.equal(calls.some((c) => c.params?.tableId === 'analyses'), false)
})

test('executeTransactionalAnalysisDeletion aborts and rolls back when parent deletion fails', async () => {
  const { client, calls } = createMockTables({ failOnParent: true })
  const matchIds = ['match-1']
  const recIds = ['rec-1']
  const analysisId = 'analysis-999'

  await assert.rejects(
    () => executeTransactionalAnalysisDeletion(client, 'db-main', analysisId, matchIds, recIds),
    /Failed to delete parent analysis analysis-999/,
  )

  // Verify rollback was invoked
  const rollbackCall = calls.find((c) => c.method === 'updateTransaction' && c.params?.rollback === true)
  assert.ok(rollbackCall)
  assert.equal(calls.some((c) => c.params?.commit === true), false)
})

test('executeTransactionalAnalysisDeletion attempts rollback and rethrows when commit fails', async () => {
  const { client, calls } = createMockTables({ failOnCommit: true })
  const matchIds = ['match-1']
  const recIds = ['rec-1']
  const analysisId = 'analysis-999'

  await assert.rejects(
    () => executeTransactionalAnalysisDeletion(client, 'db-main', analysisId, matchIds, recIds),
    /Transaction commit failed: conflict or expired/,
  )

  // Verify both commit attempt and subsequent rollback attempt occurred
  const commitCall = calls.find((c) => c.method === 'updateTransaction' && c.params?.commit === true)
  assert.ok(commitCall)
  const rollbackCall = calls.find((c) => c.method === 'updateTransaction' && c.params?.rollback === true)
  assert.ok(rollbackCall)
})

test('executeAsyncAnalysisTrigger pre-creates analyses row and triggers function execution asynchronously', async () => {
  const createRowCalls: any[] = []
  const createExecutionCalls: any[] = []

  const mockTables: AsyncTriggerTablesClient = {
    async createRow(params) {
      createRowCalls.push(params)
      return { $id: params.rowId, ...params.data }
    },
    async updateRow() {
      throw new Error('updateRow should not be called on success')
    },
  }

  const mockFn: AsyncTriggerFunctionsClient = {
    async createExecution(params) {
      createExecutionCalls.push(params)
      return { $id: 'exec-id-999', status: 'waiting' }
    },
  }

  const resultAnalysisId = await executeAsyncAnalysisTrigger(
    'user-123',
    'resume-456',
    'job-789',
    {
      tables: mockTables,
      fn: mockFn,
      functionId: 'fn-analyze-cv',
      databaseId: 'db-test',
      generateId: () => 'analysis-custom-id',
    },
  )

  // Separates Appwrite execution ID from returned analysis ID
  assert.equal(resultAnalysisId, 'analysis-custom-id')

  // Verifies pre-creation of analyses row
  assert.equal(createRowCalls.length, 1)
  assert.deepEqual(createRowCalls[0], {
    databaseId: 'db-test',
    tableId: 'analyses',
    rowId: 'analysis-custom-id',
    data: {
      user_id: 'user-123',
      resume_id: 'resume-456',
      job_id: 'job-789',
      status: 'processing',
      scoring_version: '1.0',
    },
    permissions: [
      'read("user:user-123")',
      'update("user:user-123")',
      'delete("user:user-123")',
    ],
  })

  // Verifies asynchronous function execution call
  assert.equal(createExecutionCalls.length, 1)
  assert.equal(createExecutionCalls[0].functionId, 'fn-analyze-cv')
  assert.equal(createExecutionCalls[0].async, true)
  assert.equal(createExecutionCalls[0].xpath, '/')
  assert.equal(createExecutionCalls[0].method, 'POST')
  assert.deepEqual(
    JSON.parse(createExecutionCalls[0].body),
    {
      analysisId: 'analysis-custom-id',
      resumeId: 'resume-456',
      jobId: 'job-789',
    },
  )
})

test('executeAsyncAnalysisTrigger marks row failed and throws AnalysisTriggerError when execution status is failed', async () => {
  const updateRowCalls: any[] = []

  const mockTables: AsyncTriggerTablesClient = {
    async createRow(params) {
      return { $id: params.rowId, ...params.data }
    },
    async updateRow(params) {
      updateRowCalls.push(params)
      return { $id: params.rowId, ...params.data }
    },
  }

  const mockFn: AsyncTriggerFunctionsClient = {
    async createExecution() {
      return { $id: 'exec-failed', status: 'failed', errors: 'Appwrite queue capacity exceeded' }
    },
  }

  await assert.rejects(
    () =>
      executeAsyncAnalysisTrigger('user-123', 'resume-456', 'job-789', {
        tables: mockTables,
        fn: mockFn,
        functionId: 'fn-analyze-cv',
        databaseId: 'db-test',
        generateId: () => 'analysis-fail-id',
      }),
    (err: any) => {
      assert.ok(err instanceof AnalysisTriggerError)
      assert.equal(err.code, 'EXECUTION_TRIGGER_FAILED')
      return true
    },
  )

  assert.equal(updateRowCalls.length, 1)
  assert.equal(updateRowCalls[0].databaseId, 'db-test')
  assert.equal(updateRowCalls[0].tableId, 'analyses')
  assert.equal(updateRowCalls[0].rowId, 'analysis-fail-id')
  assert.equal(updateRowCalls[0].data.status, 'failed')
  assert.equal(updateRowCalls[0].data.error_code, 'EXECUTION_TRIGGER_FAILED')
})

test('executeAsyncAnalysisTrigger marks row failed when Appwrite definitively rejects execution (HTTP 4xx)', async () => {
  const updateRowCalls: any[] = []

  const mockTables: AsyncTriggerTablesClient = {
    async createRow(params) {
      return { $id: params.rowId, ...params.data }
    },
    async updateRow(params) {
      updateRowCalls.push(params)
      return { $id: params.rowId, ...params.data }
    },
  }

  const mockFn: AsyncTriggerFunctionsClient = {
    async createExecution() {
      throw new AppwriteException('Function not found', 404, 'function_not_found')
    },
  }

  await assert.rejects(
    () =>
      executeAsyncAnalysisTrigger('user-123', 'resume-456', 'job-789', {
        tables: mockTables,
        fn: mockFn,
        functionId: 'fn-analyze-cv',
        databaseId: 'db-test',
        generateId: () => 'analysis-404-err',
      }),
    (err: any) => {
      assert.ok(err instanceof AnalysisTriggerError)
      assert.equal(err.code, 'EXECUTION_TRIGGER_FAILED')
      return true
    },
  )

  assert.equal(updateRowCalls.length, 1)
  assert.equal(updateRowCalls[0].data.status, 'failed')
  assert.equal(updateRowCalls[0].data.error_code, 'EXECUTION_TRIGGER_FAILED')
})

test('executeAsyncAnalysisTrigger preserves processing status and raises AmbiguousTriggerError on network timeout or lost response', async () => {
  const updateRowCalls: any[] = []

  const mockTables: AsyncTriggerTablesClient = {
    async createRow(params) {
      return { $id: params.rowId, ...params.data }
    },
    async updateRow(params) {
      updateRowCalls.push(params)
      return { $id: params.rowId, ...params.data }
    },
  }

  const mockFn: AsyncTriggerFunctionsClient = {
    async createExecution() {
      throw new TypeError('Failed to fetch')
    },
  }

  await assert.rejects(
    () =>
      executeAsyncAnalysisTrigger('user-123', 'resume-456', 'job-789', {
        tables: mockTables,
        fn: mockFn,
        functionId: 'fn-analyze-cv',
        databaseId: 'db-test',
        generateId: () => 'analysis-network-err',
      }),
    (err: any) => {
      assert.ok(err instanceof AmbiguousTriggerError)
      assert.equal(err.code, 'TRIGGER_AMBIGUOUS')
      assert.equal(err.analysisId, 'analysis-network-err')
      return true
    },
  )

  // Must NOT mark row as failed when acceptance is unknown
  assert.equal(updateRowCalls.length, 0)
})

test('executeAsyncAnalysisTrigger preserves processing status and raises AmbiguousTriggerError on HTTP 504 gateway timeout', async () => {
  const updateRowCalls: any[] = []

  const mockTables: AsyncTriggerTablesClient = {
    async createRow(params) {
      return { $id: params.rowId, ...params.data }
    },
    async updateRow(params) {
      updateRowCalls.push(params)
      return { $id: params.rowId, ...params.data }
    },
  }

  const mockFn: AsyncTriggerFunctionsClient = {
    async createExecution() {
      throw new AppwriteException('Gateway Timeout', 504, 'gateway_timeout')
    },
  }

  await assert.rejects(
    () =>
      executeAsyncAnalysisTrigger('user-123', 'resume-456', 'job-789', {
        tables: mockTables,
        fn: mockFn,
        functionId: 'fn-analyze-cv',
        databaseId: 'db-test',
        generateId: () => 'analysis-504-err',
      }),
    (err: any) => {
      assert.ok(err instanceof AmbiguousTriggerError)
      assert.equal(err.code, 'TRIGGER_AMBIGUOUS')
      assert.equal(err.analysisId, 'analysis-504-err')
      return true
    },
  )

  // Must NOT mark row as failed when acceptance is unknown
  assert.equal(updateRowCalls.length, 0)
})

test('executeAsyncAnalysisTrigger validates user, resume, and job parameters', async () => {
  const dummyOptions = {
    tables: {} as any,
    fn: {} as any,
    functionId: 'fn-1',
    databaseId: 'db-1',
  }

  await assert.rejects(
    () => executeAsyncAnalysisTrigger('', 'res-1', 'job-1', dummyOptions),
    (err: any) => err instanceof DataAuthorizationError,
  )

  await assert.rejects(
    () => executeAsyncAnalysisTrigger('user-1', '', 'job-1', dummyOptions),
    (err: any) => err instanceof AnalysisTriggerError && err.code === 'MISSING_RESUME_ID',
  )

  await assert.rejects(
    () => executeAsyncAnalysisTrigger('user-1', 'res-1', '  ', dummyOptions),
    (err: any) => err instanceof AnalysisTriggerError && err.code === 'MISSING_JOB_ID',
  )
})

test('fetchAnalysisDetails short-circuits on status processing without querying child tables or job/resume', async () => {
  const mockAnalysis: Analysis = {
    id: 'analysis-proc-1',
    userId: 'user-1',
    resumeId: 'res-1',
    jobId: 'job-1',
    status: 'processing',
    scoringVersion: '1.0',
    compatibilityScore: null,
    atsScore: null,
    requirementCoverage: null,
    modelId: null,
    errorCode: null,
    completedAt: null,
    createdAt: '2026-11-22T20:00:00.000Z',
    updatedAt: '2026-11-22T20:00:00.000Z',
  }

  let childMatchesCalled = 0
  let childRecsCalled = 0
  let jobCalled = 0
  let resumeCalled = 0

  const details = await fetchAnalysisDetails('user-1', 'analysis-proc-1', {
    getAnalysisFn: async () => mockAnalysis,
    getJobFn: async () => {
      jobCalled++
      return {} as JobWithRequirements
    },
    getResumeFn: async () => {
      resumeCalled++
      return {} as Resume
    },
    getRequirementMatchesFn: async () => {
      childMatchesCalled++
      return []
    },
    getRecommendationsFn: async () => {
      childRecsCalled++
      return []
    },
  })

  assert.equal(details.analysis.id, 'analysis-proc-1')
  assert.equal(details.analysis.status, 'processing')
  assert.equal(details.job, null)
  assert.equal(details.resume, null)
  assert.deepEqual(details.matches, [])
  assert.deepEqual(details.recommendations, [])

  // Assert ZERO calls were made to child tables or job/resume
  assert.equal(childMatchesCalled, 0)
  assert.equal(childRecsCalled, 0)
  assert.equal(jobCalled, 0)
  assert.equal(resumeCalled, 0)
})

test('fetchAnalysisDetails short-circuits on status failed without querying child tables', async () => {
  const mockAnalysis: Analysis = {
    id: 'analysis-fail-1',
    userId: 'user-1',
    resumeId: 'res-1',
    jobId: 'job-1',
    status: 'failed',
    scoringVersion: '1.0',
    compatibilityScore: null,
    atsScore: null,
    requirementCoverage: null,
    modelId: null,
    errorCode: 'EXECUTION_TRIGGER_FAILED',
    completedAt: '2026-11-22T20:01:00.000Z',
    createdAt: '2026-11-22T20:00:00.000Z',
    updatedAt: '2026-11-22T20:01:00.000Z',
  }

  let childMatchesCalled = 0
  let childRecsCalled = 0

  const details = await fetchAnalysisDetails('user-1', 'analysis-fail-1', {
    getAnalysisFn: async () => mockAnalysis,
    getJobFn: async () => ({} as JobWithRequirements),
    getResumeFn: async () => ({} as Resume),
    getRequirementMatchesFn: async () => {
      childMatchesCalled++
      return []
    },
    getRecommendationsFn: async () => {
      childRecsCalled++
      return []
    },
  })

  assert.equal(details.analysis.status, 'failed')
  assert.equal(details.job, null)
  assert.equal(details.resume, null)
  assert.deepEqual(details.matches, [])
  assert.deepEqual(details.recommendations, [])
  assert.equal(childMatchesCalled, 0)
  assert.equal(childRecsCalled, 0)
})

test('fetchAnalysisDetails fetches full result data when status is completed', async () => {
  const mockAnalysis: Analysis = {
    id: 'analysis-done-1',
    userId: 'user-1',
    resumeId: 'res-1',
    jobId: 'job-1',
    status: 'completed',
    scoringVersion: '1.0',
    compatibilityScore: 88,
    atsScore: 92,
    requirementCoverage: 0.9,
    modelId: 'gemini-3.8-flash',
    errorCode: null,
    completedAt: '2026-11-22T20:02:00.000Z',
    createdAt: '2026-11-22T20:00:00.000Z',
    updatedAt: '2026-11-22T20:02:00.000Z',
  }

  const mockJob: JobWithRequirements = {
    id: 'job-1',
    userId: 'user-1',
    title: 'Senior Developer',
    companyName: 'Acme',
    description: 'Dev work',
    responsibilities: 'Build stuff',
    createdAt: '2026-11-22T20:00:00.000Z',
    updatedAt: '2026-11-22T20:00:00.000Z',
    requirements: [],
  }

  const mockResume: Resume = {
    id: 'res-1',
    userId: 'user-1',
    originalFilename: 'my-cv.pdf',
    storageFileId: 'file-1',
    fileSize: 1024,
    mimeType: 'application/pdf',
    pageCount: 2,
    extractionStatus: 'completed',
    createdAt: '2026-11-22T20:00:00.000Z',
    updatedAt: '2026-11-22T20:00:00.000Z',
  }

  const mockMatches: RequirementMatch[] = [
    {
      id: 'match-1',
      analysisId: 'analysis-done-1',
      requirementId: 'req-1',
      status: 'matched',
      matchScore: 1.0,
      evidence: '5 years React',
      sourceSection: 'Experience',
      explanation: 'Matched perfectly',
      sourcePage: 1,
      createdAt: '2026-11-22T20:02:00.000Z',
    },
  ]

  const mockRecs: Recommendation[] = [
    {
      id: 'rec-1',
      analysisId: 'analysis-done-1',
      category: 'skills',
      priority: 'high',
      title: 'Highlight TypeScript',
      description: 'Add more TS details',
      suggestedAction: 'List TS version',
      createdAt: '2026-11-22T20:02:00.000Z',
    },
  ]

  let jobCalls = 0
  let resumeCalls = 0
  let matchCalls = 0
  let recCalls = 0

  const details = await fetchAnalysisDetails('user-1', 'analysis-done-1', {
    getAnalysisFn: async () => mockAnalysis,
    getJobFn: async () => {
      jobCalls++
      return mockJob
    },
    getResumeFn: async () => {
      resumeCalls++
      return mockResume
    },
    getRequirementMatchesFn: async () => {
      matchCalls++
      return mockMatches
    },
    getRecommendationsFn: async () => {
      recCalls++
      return mockRecs
    },
  })

  assert.equal(details.analysis.status, 'completed')
  assert.equal(details.job?.id, 'job-1')
  assert.equal(details.resume?.id, 'res-1')
  assert.equal(details.matches.length, 1)
  assert.equal(details.recommendations.length, 1)
  assert.equal(jobCalls, 1)
  assert.equal(resumeCalls, 1)
  assert.equal(matchCalls, 1)
  assert.equal(recCalls, 1)
})

test('resolvePollingInterval controls polling frequency and stops on query errors', () => {
  // Polling continues at 3000ms while processing and healthy
  assert.equal(resolvePollingInterval('processing'), 3000)
  assert.equal(resolvePollingInterval('processing', { status: 'success', error: null }), 3000)

  // Polling stops immediately upon confirmed completed or failed
  assert.equal(resolvePollingInterval('completed'), false)
  assert.equal(resolvePollingInterval('failed'), false)

  // Polling does not run on unknown/missing status
  assert.equal(resolvePollingInterval(undefined), false)
  assert.equal(resolvePollingInterval('unknown_state'), false)

  // Polling MUST stop when query fails even if stale cached status is still 'processing'
  assert.equal(
    resolvePollingInterval('processing', {
      status: 'error',
      error: new DataValidationError('The recommendation data returned by Appwrite was not in the expected format.'),
    }),
    false,
  )
  assert.equal(
    resolvePollingInterval('processing', {
      status: 'error',
      error: new Error('Network error'),
    }),
    false,
  )

  // Polling also stops immediately for non-transient errors regardless of status
  for (const nonTransientError of [
    new DataValidationError(),
    new DatabaseTableNotFoundError('recommendations'),
    new DataAuthorizationError(),
    new DataConfigurationError(),
    new DataNotFoundError(),
  ]) {
    assert.equal(isNonTransientPollingError(nonTransientError), true)
    assert.equal(
      resolvePollingInterval('processing', { status: 'success', error: nonTransientError }),
      false,
    )
  }

  // Transient network/server errors are not treated as non-transient
  assert.equal(isNonTransientPollingError(new TypeError('Failed to fetch')), false)
  assert.equal(
    isNonTransientPollingError(new AppwriteException('Server error', 500, 'general_unknown')),
    false,
  )
})

test('resolveAnalysisErrorPresentation maps headings accurately without defaulting all errors to Analysis Not Found', () => {
  const validationErr = new DataValidationError(
    'The recommendation data returned by Appwrite was not in the expected format.',
  )
  const validationPresentation = resolveAnalysisErrorPresentation(
    validationErr,
    validationErr.message,
  )
  assert.equal(validationPresentation.heading, 'Unable to Load Analysis Data')
  assert.notEqual(validationPresentation.heading, 'Analysis Not Found')
  assert.equal(validationPresentation.tone, 'danger')

  const tableErr = new DatabaseTableNotFoundError('recommendations')
  const tablePresentation = resolveAnalysisErrorPresentation(tableErr, tableErr.message)
  assert.equal(tablePresentation.heading, 'Database Table Not Found')
  assert.equal(tablePresentation.tone, 'warning')

  const authErr = new DataAuthorizationError('You do not have access to that record.')
  const authPresentation = resolveAnalysisErrorPresentation(authErr, authErr.message)
  assert.equal(authPresentation.heading, 'Access Denied')

  const notFoundErr = new DataNotFoundError('The requested CV analysis could not be found.')
  const notFoundPresentation = resolveAnalysisErrorPresentation(notFoundErr, notFoundErr.message)
  assert.equal(notFoundPresentation.heading, 'Analysis Not Found')

  const networkErr = new TypeError('Failed to fetch')
  const networkPresentation = resolveAnalysisErrorPresentation(
    networkErr,
    'Unable to reach the data service.',
  )
  assert.equal(networkPresentation.heading, 'Unable to Load Analysis')
})

test('isTableNotFoundError identifies table_not_found and collection_not_found accurately', () => {
  const tableErr = new AppwriteException('Table not found', 404, 'table_not_found')
  const collectionErr = new AppwriteException('Collection not found', 404, 'collection_not_found')
  const rowErr = new AppwriteException('Row not found', 404, 'row_not_found')
  const docErr = new AppwriteException('Doc not found', 404, 'document_not_found')
  const authErr = new AppwriteException('Forbidden', 403, 'general_access_forbidden')

  assert.equal(isTableNotFoundError(tableErr), true)
  assert.equal(isTableNotFoundError(collectionErr), true)
  assert.equal(isTableNotFoundError(rowErr), false)
  assert.equal(isTableNotFoundError(docErr), false)
  assert.equal(isTableNotFoundError(authErr), false)
  assert.equal(isTableNotFoundError(new Error('general error')), false)
})

test('DatabaseTableNotFoundError distinguishes missing table from missing row and exposes safe diagnostics', () => {
  const errWithId = new DatabaseTableNotFoundError('requirement_matches')
  assert.equal(errWithId.tableId, 'requirement_matches')
  assert.equal(errWithId.name, 'DatabaseTableNotFoundError')
  assert.equal(isDatabaseTableNotFoundError(errWithId), true)
  assert.match(errWithId.message, /requirement_matches/)
  assert.match(errWithId.message, /Appwrite Console/)

  // Does not expose secrets or tokens
  assert.doesNotMatch(errWithId.message, /key|token|jwt|secret/i)

  const errWithoutId = new DatabaseTableNotFoundError()
  assert.equal(isDatabaseTableNotFoundError(errWithoutId), true)
  assert.match(errWithoutId.message, /Appwrite Console/)
})

test('getDataErrorMessage distinguishes missing row from missing table and eliminates Phase 3 misdirection', () => {
  // 1. Missing row returns document not found message
  const rowNotFound = new DataNotFoundError('The requested CV analysis could not be found or may have been deleted.')
  assert.equal(
    getDataErrorMessage(rowNotFound),
    'The requested CV analysis could not be found or may have been deleted.',
  )

  // 2. DatabaseTableNotFoundError returns safe diagnostic identifying the missing table
  const tableMissing = new DatabaseTableNotFoundError('analyses')
  const tableMsg = getDataErrorMessage(tableMissing)
  assert.match(tableMsg, /analyses/)
  assert.match(tableMsg, /Appwrite Console/)
  assert.doesNotMatch(tableMsg, /Phase 3/i)

  // 3. Raw Appwrite table_not_found returns accurate console guidance without Phase 3 misdirection
  const rawTableErr = new AppwriteException('Table with requested ID not found', 404, 'table_not_found')
  const rawTableMsg = getDataErrorMessage(rawTableErr)
  assert.equal(
    rawTableMsg,
    'A required Appwrite table was not found. Please verify your table configuration in Appwrite Console.',
  )
  assert.doesNotMatch(rawTableMsg, /Phase 3/i)

  // 4. Raw Appwrite collection_not_found
  const rawColErr = new AppwriteException('Collection not found', 404, 'collection_not_found')
  const rawColMsg = getDataErrorMessage(rawColErr)
  assert.equal(
    rawColMsg,
    'A required Appwrite table or collection was not found. Please verify your table configuration in Appwrite Console.',
  )
  assert.doesNotMatch(rawColMsg, /Phase 3/i)

  // 5. Database not found
  const rawDbErr = new AppwriteException('Database not found', 404, 'database_not_found')
  assert.equal(
    getDataErrorMessage(rawDbErr),
    'The configured Appwrite database was not found. Please verify your Appwrite database configuration.',
  )
})
