import {
  MATCH_STATUS_SCORES,
  type RequirementMatchStatus,
} from './data-constants.ts'
import type { JobRequirement, RequirementMatch } from '../types/data.ts'

export const DEFAULT_CATEGORY_WEIGHTS: Record<string, number> = {
  required_technical_skills: 30.0,
  relevant_experience: 20.0,
  education_qualifications: 15.0,
  relevant_projects: 15.0,
  responsibilities_alignment: 10.0,
  preferred_skills: 10.0,
}

export const CATEGORY_DISPLAY_NAMES: Record<string, string> = {
  required_technical_skills: 'Required Technical Skills',
  relevant_experience: 'Relevant Experience',
  education_qualifications: 'Education & Qualifications',
  relevant_projects: 'Relevant Projects',
  responsibilities_alignment: 'Responsibilities Alignment',
  preferred_skills: 'Preferred Skills',
}

export const CATEGORY_ALIASES: Record<string, string> = {
  required_skill: 'required_technical_skills',
  required_skills: 'required_technical_skills',
  required_technical_skills: 'required_technical_skills',
  technical_skills: 'required_technical_skills',
  experience: 'relevant_experience',
  relevant_experience: 'relevant_experience',
  work_experience: 'relevant_experience',
  education: 'education_qualifications',
  education_qualifications: 'education_qualifications',
  qualifications: 'education_qualifications',
  project: 'relevant_projects',
  projects: 'relevant_projects',
  relevant_projects: 'relevant_projects',
  responsibility: 'responsibilities_alignment',
  responsibilities: 'responsibilities_alignment',
  responsibilities_alignment: 'responsibilities_alignment',
  preferred_skill: 'preferred_skills',
  preferred_skills: 'preferred_skills',
  nice_to_have: 'preferred_skills',
  other: 'relevant_projects',
}

/**
 * Banker's rounding (round half to even) matching Python 3's built-in round().
 */
export function pyRound(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals)
  const n = val * factor
  const i = Math.floor(n)
  const diff = n - i
  if (Math.abs(diff - 0.5) < 1e-8) {
    return (i % 2 === 0 ? i : i + 1) / factor
  }
  return Math.round(n) / factor
}

export function resolveCategory(rawCategory: string | null | undefined): string {

  if (!rawCategory) {
    return 'required_technical_skills'
  }
  const cleaned = rawCategory.trim().toLowerCase().replace(/ /g, '_').replace(/-/g, '_')
  return CATEGORY_ALIASES[cleaned] ?? 'required_technical_skills'
}

export function normalizeMatchScore(status: RequirementMatchStatus | string): number {
  return MATCH_STATUS_SCORES[status as RequirementMatchStatus] ?? 0.0
}

export interface ClientCategoryScore {
  category: string
  displayName: string
  weight: number
  achieved: number
  maxPossible: number
  percentage: number
  isActive: boolean
}

export interface ClientScoringBreakdown {
  overallScore: number
  categoryScores: ClientCategoryScore[]
  requirementCoverage: number
  activeCategories: string[]
  missingCategories: string[]
  totalEvaluableWeight: number
  isSparseJob: boolean
  counts: {
    matched: number
    partiallyMatched: number
    notDemonstrated: number
    explicitlyMissing: number
    total: number
  }
}

/**
 * Reconstruct deterministic category-level scoring from job requirements and
 * requirement matches, exactly mirroring the Python backend algorithm.
 */
export function reconstructCategoryScores(
  jobRequirements: Pick<JobRequirement, 'id' | 'category' | 'weight'>[],
  requirementMatches: Pick<RequirementMatch, 'requirementId' | 'status'>[],
): ClientScoringBreakdown {
  const metaLookup = new Map<string, Pick<JobRequirement, 'id' | 'category' | 'weight'>>()
  for (const req of jobRequirements) {
    metaLookup.set(req.id, req)
  }

  const categoryBuckets: Record<string, [number, number][]> = {
    required_technical_skills: [],
    relevant_experience: [],
    education_qualifications: [],
    relevant_projects: [],
    responsibilities_alignment: [],
    preferred_skills: [],
  }

  let matchedCount = 0
  let partiallyMatchedCount = 0
  let notDemonstratedCount = 0
  let explicitlyMissingCount = 0

  for (const match of requirementMatches) {
    const authoritativeScore = normalizeMatchScore(match.status)

    switch (match.status) {
      case 'matched':
        matchedCount += 1
        break
      case 'partially_matched':
        partiallyMatchedCount += 1
        break
      case 'not_demonstrated':
        notDemonstratedCount += 1
        break
      case 'explicitly_missing':
        explicitlyMissingCount += 1
        break
      default:
        break
    }

    const reqMeta = metaLookup.get(match.requirementId)
    const rawCat = reqMeta?.category ?? 'required_technical_skills'
    const category = resolveCategory(rawCat)

    const rawWeight = reqMeta?.weight ?? 1.0
    const reqWeight = Math.max(0.1, Math.min(10.0, Number(rawWeight) || 1.0))

    if (!categoryBuckets[category]) {
      categoryBuckets[category] = []
    }
    categoryBuckets[category].push([authoritativeScore, reqWeight])
  }

  const categoryScores: ClientCategoryScore[] = []
  let overallScore = 0.0
  const activeCategories: string[] = []
  const missingCategories: string[] = []

  for (const [cat, baseWeight] of Object.entries(DEFAULT_CATEGORY_WEIGHTS)) {
    const items = categoryBuckets[cat] ?? []
    if (items.length > 0) {
      activeCategories.push(cat)
      const totalItemWeight = items.reduce((sum, [, w]) => sum + w, 0)
      const earnedWeighted = items.reduce((sum, [score, w]) => sum + score * w, 0)

      const categoryRatio = totalItemWeight > 0 ? earnedWeighted / totalItemWeight : 0.0
      // Round to 2 decimal places to match Python round(category_ratio * base_weight, 2)
      const achieved = pyRound(categoryRatio * baseWeight, 2)
      overallScore += achieved

      const percentage = baseWeight > 0 ? Math.round((achieved / baseWeight) * 100) : 0

      categoryScores.push({
        category: cat,
        displayName: CATEGORY_DISPLAY_NAMES[cat] ?? cat,
        weight: baseWeight,
        achieved,
        maxPossible: baseWeight,
        percentage,
        isActive: true,
      })
    } else {
      missingCategories.push(cat)
      categoryScores.push({
        category: cat,
        displayName: CATEGORY_DISPLAY_NAMES[cat] ?? cat,
        weight: baseWeight,
        achieved: 0.0,
        maxPossible: baseWeight,
        percentage: 0,
        isActive: false,
      })
    }
  }

  // Round overallScore to 1 decimal place matching Python round(max(0.0, min(100.0, overall_score)), 1)
  overallScore = pyRound(Math.max(0.0, Math.min(100.0, overallScore)), 1)

  const totalEvaluableWeight = pyRound(
    activeCategories.reduce((sum, cat) => sum + (DEFAULT_CATEGORY_WEIGHTS[cat] ?? 0), 0),
    1,
  )

  const isSparseJob = activeCategories.length < 3 || totalEvaluableWeight < 60.0

  const totalRequirements = requirementMatches.length
  const coverage =
    totalRequirements > 0
      ? (matchedCount * 1.0 + partiallyMatchedCount * 0.5) / totalRequirements
      : 0.0
  const requirementCoverage = pyRound(Math.max(0.0, Math.min(1.0, coverage)), 3)

  return {
    overallScore,
    categoryScores,
    requirementCoverage,
    activeCategories,
    missingCategories,
    totalEvaluableWeight,
    isSparseJob,
    counts: {
      matched: matchedCount,
      partiallyMatched: partiallyMatchedCount,
      notDemonstrated: notDemonstratedCount,
      explicitlyMissing: explicitlyMissingCount,
      total: totalRequirements,
    },
  }
}
