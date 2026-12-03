import type {
  AnalysisStatus,
  JobRequirementCategory,
  JobRequirementImportance,
  RecommendationPriority,
  RequirementMatchStatus,
  ResumeExtractionStatus,
} from '../lib/data-constants'

/**
 * Narrow domain types consumed by the UI. Appwrite row shapes stay inside the
 * service modules.
 */
export interface UserProfile {
  id: string
  displayName: string
  createdAt: string
  updatedAt: string
}

export interface Resume {
  id: string
  userId: string
  originalFilename: string
  storageFileId: string
  fileSize: number
  mimeType: string
  pageCount: number | null
  extractionStatus: ResumeExtractionStatus
  createdAt: string
  updatedAt: string
}

export interface Job {
  id: string
  userId: string
  title: string
  companyName: string | null
  description: string
  responsibilities: string | null
  createdAt: string
  updatedAt: string
}

export interface JobRequirement {
  id: string
  jobId: string
  category: JobRequirementCategory
  description: string
  importance: JobRequirementImportance
  weight: number
  createdAt: string
  updatedAt: string
}

export interface JobWithRequirements extends Job {
  requirements: JobRequirement[]
}

export interface JobRequirementInput {
  /** Present only when editing an existing requirement. */
  id?: string
  category: JobRequirementCategory
  description: string
  importance: JobRequirementImportance
  weight: number
}

export interface JobInput {
  title: string
  companyName: string
  description: string
  responsibilities: string
  requirements: JobRequirementInput[]
}

export interface Analysis {
  id: string
  userId: string
  resumeId: string
  jobId: string
  status: AnalysisStatus
  scoringVersion: string
  compatibilityScore: number | null
  atsScore: number | null
  requirementCoverage: number | null
  modelId: string | null
  errorCode: string | null
  completedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface RequirementMatch {
  id: string
  analysisId: string
  requirementId: string
  status: RequirementMatchStatus
  matchScore: number
  evidence: string | null
  sourceSection: string | null
  explanation: string | null
  sourcePage: number | null
  createdAt: string
}

export interface Recommendation {
  id: string
  analysisId: string
  category: string
  priority: RecommendationPriority
  title: string
  description: string
  suggestedAction: string | null
  createdAt: string
}

export interface AnalysisDetails {
  analysis: Analysis
  job: JobWithRequirements | null
  resume: Resume | null
  matches: RequirementMatch[]
  recommendations: Recommendation[]
}

export interface Report {
  id: string
  userId: string
  analysisId: string
  storageFileId: string
  createdAt: string
}

export interface GenerateReportResult {
  reportId: string
  analysisId: string
  storageFileId: string
  status: 'ready'
  reused: boolean
  pdfBase64?: string
}
