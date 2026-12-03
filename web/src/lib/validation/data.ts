import { z } from 'zod'
import {
  ANALYSIS_STATUSES,
  JOB_REQUIREMENT_CATEGORIES,
  JOB_REQUIREMENT_IMPORTANCE_LEVELS,
  RECOMMENDATION_PRIORITIES,
  REQUIREMENT_MATCH_STATUSES,
  RESUME_EXTRACTION_STATUSES,
} from '../data-constants.ts'

const idSchema = z.string().trim().min(1).max(36)
const timestampSchema = z.string().min(1)
const nullishText = (max: number) => z.string().max(max).nullish()

/**
 * Recommendation priority stored in Appwrite as either:
 * - Backend integer 1..5 (1 = highest priority, 5 = lowest priority)
 * - Legacy/UI string enum 'high' | 'medium' | 'low' (case-insensitive)
 */
export const recommendationRowPrioritySchema = z.union([
  z.number().int().min(1).max(5),
  z
    .string()
    .trim()
    .refine(
      (value) =>
        (RECOMMENDATION_PRIORITIES as readonly string[]).includes(value.toLowerCase()),
      { message: 'Invalid recommendation priority.' },
    ),
])

const systemRowShape = {
  $id: idSchema,
  $createdAt: timestampSchema,
  $updatedAt: timestampSchema,
}

export const profileRowSchema = z.object({
  ...systemRowShape,
  display_name: z.string().trim().min(1).max(128),
})

export const resumeRowSchema = z.object({
  ...systemRowShape,
  user_id: idSchema,
  original_filename: z.string().min(1).max(255),
  storage_file_id: idSchema,
  file_size: z.number().int().min(1),
  mime_type: z.string().min(1).max(100),
  page_count: z.number().int().min(1).nullish(),
  extraction_status: z.enum(RESUME_EXTRACTION_STATUSES),
})

export const jobRowSchema = z.object({
  ...systemRowShape,
  user_id: idSchema,
  title: z.string().trim().min(1).max(200),
  company_name: nullishText(200),
  description: z.string().min(1).max(30_000),
  responsibilities: nullishText(20_000),
})

export const jobRequirementRowSchema = z.object({
  ...systemRowShape,
  job_id: idSchema,
  category: z.enum(JOB_REQUIREMENT_CATEGORIES),
  description: z.string().trim().min(1).max(2_000),
  importance: z.enum(JOB_REQUIREMENT_IMPORTANCE_LEVELS),
  weight: z.number().min(0.1).max(10),
})

export const analysisRowSchema = z.object({
  ...systemRowShape,
  user_id: idSchema,
  resume_id: idSchema,
  job_id: idSchema,
  status: z.enum(ANALYSIS_STATUSES),
  scoring_version: z.string().nullish(),
  compatibility_score: z.number().nullish(),
  ats_score: z.number().nullish(),
  requirement_coverage: z.number().nullish(),
  model_id: z.string().nullish(),
  error_code: z.string().nullish(),
  completed_at: z.string().nullish(),
})

export const requirementMatchRowSchema = z.object({
  ...systemRowShape,
  analysis_id: idSchema,
  requirement_id: idSchema,
  status: z.enum(REQUIREMENT_MATCH_STATUSES),
  match_score: z.number().min(0).max(1),
  evidence: nullishText(2000),
  source_section: nullishText(200),
  explanation: nullishText(1000),
  source_page: z.number().int().min(1).nullish(),
})

export const recommendationRowSchema = z.object({
  ...systemRowShape,
  analysis_id: idSchema,
  category: z.string().min(1).max(100),
  priority: recommendationRowPrioritySchema,
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(2000),
  suggested_action: nullishText(1000),
})

export const reportRowSchema = z.object({
  ...systemRowShape,
  user_id: idSchema,
  analysis_id: idSchema,
  storage_file_id: idSchema,
})

export const generateReportResponseSchema = z.object({
  reportId: idSchema,
  analysisId: idSchema,
  storageFileId: idSchema,
  status: z.literal('ready'),
  reused: z.boolean().optional().default(false),
  pdfBase64: z.string().min(1).optional(),
})

export type ProfileRowData = z.infer<typeof profileRowSchema>
export type ResumeRowData = z.infer<typeof resumeRowSchema>
export type JobRowData = z.infer<typeof jobRowSchema>
export type JobRequirementRowData = z.infer<typeof jobRequirementRowSchema>
export type AnalysisRowData = z.infer<typeof analysisRowSchema>
export type RequirementMatchRowData = z.infer<typeof requirementMatchRowSchema>
export type RecommendationRowData = z.infer<typeof recommendationRowSchema>
export type ReportRowData = z.infer<typeof reportRowSchema>
