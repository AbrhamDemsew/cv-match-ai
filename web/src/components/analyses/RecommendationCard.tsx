import { Lightbulb, Wrench } from 'lucide-react'
import type { Recommendation } from '../../types/data'
import { StatusBadge, type StatusTone } from '../common/StatusBadge'

interface RecommendationCardProps {
  recommendation: Recommendation
}

export function RecommendationCard({ recommendation }: RecommendationCardProps) {
  const priorityTone: StatusTone =
    recommendation.priority === 'high'
      ? 'danger'
      : recommendation.priority === 'medium'
        ? 'warning'
        : 'neutral'

  return (
    <article className="ds-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={priorityTone} showIcon>
            {recommendation.priority} priority
          </StatusBadge>
          <span className="text-xs font-medium tracking-wide text-fg-muted uppercase">
            {recommendation.category.replace(/_/g, ' ')}
          </span>
        </div>
      </div>

      <div className="mt-3 flex items-start gap-3">
        <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-status-warning-border bg-status-warning-soft text-status-warning">
          <Lightbulb className="size-4" aria-hidden="true" />
        </div>
        <div className="min-w-0 space-y-1">
          <h4 className="text-sm font-semibold text-fg">{recommendation.title}</h4>
          <p className="text-xs leading-5 text-fg-secondary">{recommendation.description}</p>
        </div>
      </div>

      {recommendation.suggestedAction ? (
        <div className="ds-well mt-3.5 flex items-start gap-2.5 p-3 text-xs text-fg-secondary">
          <Wrench className="mt-0.5 size-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
          <div className="min-w-0">
            <span className="font-semibold text-fg">Suggested action: </span>
            <span className="font-mono text-[11px] leading-5 text-fg-secondary">
              {recommendation.suggestedAction}
            </span>
          </div>
        </div>
      ) : null}
    </article>
  )
}
