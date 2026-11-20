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
  const valid = {
    $id: 'rec-1',
    $createdAt: '2026-11-19T12:00:00Z',
    $updatedAt: '2026-11-19T12:00:00Z',
    analysis_id: 'analysis-123',
    category: 'ats',
    priority: 'high',
    title: 'Standardize Section Headings',
    description: 'Use standard headings like Experience and Education',
    suggested_action: 'Rename Work History to Experience',
  }
  const parsed = recommendationRowSchema.safeParse(valid)
  assert.ok(parsed.success)
  assert.equal(parsed.data.priority, 'high')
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
