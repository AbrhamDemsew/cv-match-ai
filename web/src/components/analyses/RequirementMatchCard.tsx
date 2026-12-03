import { ChevronDown, ChevronUp, FileText, Quote } from 'lucide-react'
import { useState } from 'react'
import { MATCH_STATUS_LABELS } from '../../lib/data-constants'
import type { JobRequirement, RequirementMatch } from '../../types/data'
import { StatusBadge, type StatusTone } from '../common/StatusBadge'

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
    <article className="ds-card p-4 transition-colors duration-150 hover:border-border-hover sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={tone} showIcon>
              {statusLabel}
            </StatusBadge>
            {requirement ? (
              <span className="ds-tabular text-xs font-medium text-fg-muted capitalize">
                {requirement.category.replace(/_/g, ' ')} · Weight: {requirement.weight}
              </span>
            ) : null}
          </div>
          <h3 className="text-sm font-semibold leading-6 text-fg">
            {requirement ? requirement.description : `Requirement ID: ${match.requirementId}`}
          </h3>
        </div>

        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded(!isExpanded)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface-subtle px-2.5 py-1.5 text-xs font-medium text-fg-secondary transition-colors duration-150 hover:bg-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-focus"
        >
          {isExpanded ? (
            <>
              Hide evidence <ChevronUp className="size-3.5" aria-hidden="true" />
            </>
          ) : (
            <>
              View evidence <ChevronDown className="size-3.5" aria-hidden="true" />
            </>
          )}
        </button>
      </div>

      {match.explanation ? (
        <p className="mt-2.5 border-l-2 border-border-control pl-3 text-xs leading-5 text-fg-secondary">
          {match.explanation}
        </p>
      ) : null}

      {isExpanded ? (
        <div className="ds-well mt-3.5 space-y-3 p-3.5 text-xs">
          {match.evidence ? (
            <div>
              <div className="flex items-center gap-1.5 font-semibold text-fg">
                <Quote className="size-3.5 text-fg-muted" aria-hidden="true" />
                <span>Extracted CV Evidence</span>
              </div>
              <blockquote className="mt-1.5 rounded-[var(--radius-control)] border border-border bg-surface p-2.5 leading-5 text-fg-secondary italic">
                &ldquo;{match.evidence}&rdquo;
              </blockquote>
            </div>
          ) : (
            <p className="text-fg-muted italic">No direct evidence quote identified in the CV.</p>
          )}

          <div className="ds-tabular flex flex-wrap items-center gap-4 border-t border-border-subtle pt-2.5 text-fg-muted">
            {match.sourceSection ? (
              <div className="flex items-center gap-1.5">
                <FileText className="size-3.5 text-fg-muted" aria-hidden="true" />
                <span>
                  Section: <strong className="font-semibold text-fg">{match.sourceSection}</strong>
                </span>
              </div>
            ) : null}
            {match.sourcePage ? (
              <div>
                Page: <strong className="font-semibold text-fg">{match.sourcePage}</strong>
              </div>
            ) : null}
            <div>
              Score contribution:{' '}
              <strong className="font-semibold text-fg">{match.matchScore}</strong>
            </div>
          </div>
        </div>
      ) : null}
    </article>
  )
}
