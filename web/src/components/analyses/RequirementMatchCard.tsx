import { useState } from 'react'
import { ChevronDown, ChevronUp, FileText, Quote } from 'lucide-react'
import { MATCH_STATUS_LABELS } from '../../lib/data-constants'
import { StatusBadge, type StatusTone } from '../common/StatusBadge'
import type { JobRequirement, RequirementMatch } from '../../types/data'

interface RequirementMatchCardProps {
  match: RequirementMatch
  requirement?: JobRequirement
}

export function RequirementMatchCard({ match, requirement }: RequirementMatchCardProps) {
  const [isExpanded, setIsExpanded] = useState(false)

  const tone: StatusTone =
    match.status === 'matched'
      ? 'success'
      : match.status === 'partially_matched'
        ? 'warning'
        : match.status === 'explicitly_missing'
          ? 'danger'
          : 'neutral'

  const statusLabel = MATCH_STATUS_LABELS[match.status] ?? match.status

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs transition-shadow hover:shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 max-w-xl">
          <div className="flex items-center gap-2">
            <StatusBadge tone={tone}>{statusLabel}</StatusBadge>
            {requirement ? (
              <span className="text-xs font-medium text-slate-500 capitalize">
                {requirement.category.replace(/_/g, ' ')} • Weight: {requirement.weight}
              </span>
            ) : null}
          </div>
          <p className="text-sm font-semibold text-slate-900 mt-1">
            {requirement ? requirement.description : `Requirement ID: ${match.requirementId}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
        >
          {isExpanded ? (
            <>
              Hide details <ChevronUp className="size-3.5" />
            </>
          ) : (
            <>
              View evidence <ChevronDown className="size-3.5" />
            </>
          )}
        </button>
      </div>

      {match.explanation ? (
        <p className="mt-2 text-xs text-slate-600 border-l-2 border-slate-200 pl-2">
          {match.explanation}
        </p>
      ) : null}

      {isExpanded ? (
        <div className="mt-3 space-y-2.5 rounded-lg bg-slate-50 p-3 text-xs border border-slate-100">
          {match.evidence ? (
            <div>
              <div className="flex items-center gap-1 font-semibold text-slate-700">
                <Quote className="size-3.5 text-slate-400" />
                <span>Extracted CV Evidence:</span>
              </div>
              <blockquote className="mt-1 italic text-slate-700 bg-white p-2 rounded border border-slate-200/60 font-serif">
                "{match.evidence}"
              </blockquote>
            </div>
          ) : (
            <p className="text-slate-500 italic">No direct evidence quote identified in CV.</p>
          )}

          <div className="flex flex-wrap items-center gap-4 text-slate-500 pt-1 border-t border-slate-200/60">
            {match.sourceSection ? (
              <div className="flex items-center gap-1">
                <FileText className="size-3.5 text-slate-400" />
                <span>Section: <strong>{match.sourceSection}</strong></span>
              </div>
            ) : null}
            {match.sourcePage ? (
              <div>
                Page: <strong>{match.sourcePage}</strong>
              </div>
            ) : null}
            <div>
              Score Contribution: <strong>{match.matchScore}</strong>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
