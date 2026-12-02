import { DataAuthorizationError, DataValidationError } from './data-errors.ts'
import type { RecommendationPriority } from './data-constants.ts'
import { recommendationRowSchema } from './validation/data.ts'
import type {
  Analysis,
  AnalysisDetails,
  JobWithRequirements,
  Recommendation,
  RequirementMatch,
  Resume,
} from '../types/data.ts'

/**
 * Map persisted recommendation priority into UI enum values.
 *
 * Backend schemas (`appwrite/functions/analyze-cv/src/schemas.py`) define priority
 * as an integer 1..5 where 1 is highest priority:
 * - 1–2 -> 'high'
 * - 3   -> 'medium'
 * - 4–5 -> 'low'
 *
 * String values ('high' | 'medium' | 'low', case-insensitive) are preserved for
 * backwards compatibility.
 */
export function normalizeRecommendationPriority(
  priority: number | string,
): RecommendationPriority {
  if (typeof priority === 'number') {
    if (priority <= 2) {
      return 'high'
    }
    if (priority === 3) {
      return 'medium'
    }
    return 'low'
  }

  const normalized = priority.trim().toLowerCase()
  if (normalized === 'high' || normalized === 'medium' || normalized === 'low') {
    return normalized
  }

  throw new DataValidationError(
    'The recommendation data returned by Appwrite was not in the expected format.',
  )
}

/**
 * Validate and normalize a raw Appwrite `recommendations` row into a domain Recommendation.
 */
export function parseRecommendationRow(
  row: unknown,
  expectedAnalysisId: string,
): Recommendation {
  const parsed = recommendationRowSchema.safeParse(row)
  if (!parsed.success) {
    throw new DataValidationError(
      'The recommendation data returned by Appwrite was not in the expected format.',
    )
  }
  if (parsed.data.analysis_id !== expectedAnalysisId) {
    throw new DataAuthorizationError('Recommendation parent mismatch.')
  }

  const rawSuggestedAction = parsed.data.suggested_action
  const suggestedAction =
    typeof rawSuggestedAction === 'string' && rawSuggestedAction.trim().length > 0
      ? rawSuggestedAction
      : null

  return {
    id: parsed.data.$id,
    analysisId: parsed.data.analysis_id,
    category: parsed.data.category,
    priority: normalizeRecommendationPriority(parsed.data.priority),
    title: parsed.data.title,
    description: parsed.data.description,
    suggestedAction,
    createdAt: parsed.data.$createdAt,
  }
}

export interface FetchAnalysisDetailsOptions {
  getAnalysisFn: (userId: string, analysisId: string) => Promise<Analysis>
  getJobFn: (userId: string, jobId: string) => Promise<JobWithRequirements>
  getResumeFn: (userId: string, resumeId: string) => Promise<Resume>
  getRequirementMatchesFn: (userId: string, analysisId: string) => Promise<RequirementMatch[]>
  getRecommendationsFn: (userId: string, analysisId: string) => Promise<Recommendation[]>
}

/**
 * Fetch complete analysis details including analysis, job with requirements, resume, matches, and recommendations.
 *
 * Short-circuits when status is 'processing' or 'failed' to return empty child collections without querying
 * requirement_matches or recommendations tables prematurely.
 */
export async function fetchAnalysisDetails(
  userId: string,
  analysisId: string,
  fetchers: FetchAnalysisDetailsOptions,
): Promise<AnalysisDetails> {
  const analysis = await fetchers.getAnalysisFn(userId, analysisId)

  // Short-circuit: When processing or failed, do not query child tables (requirement_matches / recommendations)
  if (analysis.status === 'processing' || analysis.status === 'failed') {
    return {
      analysis,
      job: null,
      resume: null,
      matches: [],
      recommendations: [],
    }
  }

  const [job, resume, matches, recommendations] = await Promise.all([
    fetchers.getJobFn(userId, analysis.jobId),
    fetchers.getResumeFn(userId, analysis.resumeId),
    fetchers.getRequirementMatchesFn(userId, analysis.id),
    fetchers.getRecommendationsFn(userId, analysis.id),
  ])

  return {
    analysis,
    job,
    resume,
    matches,
    recommendations,
  }
}
