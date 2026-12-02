export const AUTH_QUERY_KEY = ['auth', 'current-user'] as const

export const dataQueryKeys = {
  profile: (userId: string) => ['profile', userId] as const,
  resumes: (userId: string) => ['resumes', userId] as const,
  jobs: (userId: string) => ['jobs', userId] as const,
  job: (userId: string, jobId: string) => ['jobs', userId, jobId] as const,
  analyses: (userId: string) => ['analyses', userId] as const,
  analysis: (userId: string, analysisId: string) => ['analyses', userId, analysisId] as const,
  analysisDetails: (userId: string, analysisId: string) =>
    ['analyses', userId, analysisId, 'details'] as const,
  requirementMatches: (analysisId: string) => ['requirementMatches', analysisId] as const,
  recommendations: (analysisId: string) => ['recommendations', analysisId] as const,
  reports: (userId: string) => ['reports', userId] as const,
  analysisReport: (userId: string, analysisId: string) =>
    ['reports', userId, 'analysis', analysisId] as const,
} as const
