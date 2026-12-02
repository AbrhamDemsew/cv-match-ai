import type {
  Analysis,
  AnalysisDetails,
  JobWithRequirements,
  Recommendation,
  RequirementMatch,
  Resume,
} from '../types/data.ts'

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
