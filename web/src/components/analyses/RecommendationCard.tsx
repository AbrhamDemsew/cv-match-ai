import { Lightbulb, Wrench } from 'lucide-react'
import { StatusBadge, type StatusTone } from '../common/StatusBadge'
import type { Recommendation } from '../../types/data'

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
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2">
          <StatusBadge tone={priorityTone}>{recommendation.priority} priority</StatusBadge>
          <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">
            {recommendation.category.replace(/_/g, ' ')}
          </span>
        </div>
      </div>

      <div className="mt-3 flex items-start gap-3">
        <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
          <Lightbulb className="size-4" />
        </div>
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-slate-900">{recommendation.title}</h4>
          <p className="text-xs text-slate-600 leading-relaxed">{recommendation.description}</p>
        </div>
      </div>

      {recommendation.suggestedAction ? (
        <div className="mt-3 rounded-md bg-slate-50 p-2.5 text-xs text-slate-700 border border-slate-100 flex items-start gap-2">
          <Wrench className="size-3.5 text-slate-400 mt-0.5 shrink-0" />
          <div>
            <span className="font-semibold text-slate-800">Suggested Action: </span>
            <span className="font-mono text-[11px] text-slate-800">
              {recommendation.suggestedAction}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  )
}
