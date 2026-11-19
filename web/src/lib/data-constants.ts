export const RESUME_EXTRACTION_STATUSES = [
  'pending',
  'processing',
  'completed',
  'failed',
] as const

export type ResumeExtractionStatus = (typeof RESUME_EXTRACTION_STATUSES)[number]

export const JOB_REQUIREMENT_CATEGORIES = [
  'required_skill',
  'preferred_skill',
  'experience',
  'education',
  'responsibility',
  'other',
] as const

export type JobRequirementCategory = (typeof JOB_REQUIREMENT_CATEGORIES)[number]

export const JOB_REQUIREMENT_IMPORTANCE_LEVELS = ['required', 'preferred'] as const

export type JobRequirementImportance = (typeof JOB_REQUIREMENT_IMPORTANCE_LEVELS)[number]

export const JOB_REQUIREMENT_CATEGORY_LABELS: Record<JobRequirementCategory, string> = {
  required_skill: 'Required skill',
  preferred_skill: 'Preferred skill',
  experience: 'Experience',
  education: 'Education',
  responsibility: 'Responsibility',
  other: 'Other',
}

export const JOB_REQUIREMENT_IMPORTANCE_LABELS: Record<JobRequirementImportance, string> = {
  required: 'Required',
  preferred: 'Preferred',
}

export const RESUME_EXTRACTION_STATUS_LABELS: Record<ResumeExtractionStatus, string> = {
  pending: 'Awaiting extraction',
  processing: 'Processing',
  completed: 'Extracted',
  failed: 'Extraction failed',
}

export const ANALYSIS_STATUSES = ['processing', 'completed', 'failed'] as const
export type AnalysisStatus = (typeof ANALYSIS_STATUSES)[number]

export const REQUIREMENT_MATCH_STATUSES = [
  'matched',
  'partially_matched',
  'not_demonstrated',
  'explicitly_missing',
] as const
export type RequirementMatchStatus = (typeof REQUIREMENT_MATCH_STATUSES)[number]

export const RECOMMENDATION_PRIORITIES = ['high', 'medium', 'low'] as const
export type RecommendationPriority = (typeof RECOMMENDATION_PRIORITIES)[number]

export const MATCH_STATUS_SCORES: Record<RequirementMatchStatus, number> = {
  matched: 1.0,
  partially_matched: 0.5,
  not_demonstrated: 0.0,
  explicitly_missing: 0.0,
}

export const MATCH_STATUS_LABELS: Record<RequirementMatchStatus, string> = {
  matched: 'Matched',
  partially_matched: 'Partially Matched',
  not_demonstrated: 'Not Demonstrated',
  explicitly_missing: 'Missing',
}

export const RECOMMENDATION_PRIORITY_ORDER: Record<RecommendationPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
}

export const ATS_TIERS = [
  {
    min: 80,
    label: 'High',
    color: 'green',
    description: 'Strong ATS readability and standard structure.',
  },
  {
    min: 60,
    label: 'Moderate',
    color: 'yellow',
    description: 'Acceptable ATS compatibility with minor layout or section gaps.',
  },
  {
    min: 0,
    label: 'Needs Improvement',
    color: 'red',
    description: 'Significant formatting or structural issues that may hinder ATS parsing.',
  },
] as const

export function getAtsTier(score: number | null | undefined): (typeof ATS_TIERS)[number] {
  const safeScore = typeof score === 'number' && !Number.isNaN(score) ? score : 0
  for (const tier of ATS_TIERS) {
    if (safeScore >= tier.min) {
      return tier
    }
  }
  return ATS_TIERS[2]
}

/**
 * Keep the requirement cap below Appwrite's smallest transaction limit. On the

 * Free plan a transaction can stage 100 operations. Replacing a full job can
 * stage the job update, up to 45 requirement creates, and up to 45 deletes
 * (91 operations total), leaving headroom for the client to commit safely.
 */
export const MAX_JOB_REQUIREMENTS = 45
export const DATA_LIST_LIMIT = 100

export const TABLE_IDS = {
  profiles: 'profiles',
  resumes: 'resumes',
  jobs: 'jobs',
  jobRequirements: 'job_requirements',
  analyses: 'analyses',
  requirementMatches: 'requirement_matches',
  recommendations: 'recommendations',
  reports: 'reports',
} as const
