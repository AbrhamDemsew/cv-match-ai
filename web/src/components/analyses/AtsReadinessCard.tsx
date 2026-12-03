import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { getAtsTier } from '../../lib/data-constants'
import type { Recommendation } from '../../types/data'
import { StatusBadge } from '../common/StatusBadge'

interface AtsReadinessCardProps {
  atsScore: number | null | undefined
  recommendations: Recommendation[]
}

export function AtsReadinessCard({ atsScore, recommendations }: AtsReadinessCardProps) {
  const tier = getAtsTier(atsScore)
  const atsRecs = recommendations.filter((r) => r.category.toLowerCase() === 'ats')

  const badgeTone =
    tier.color === 'green' ? 'success' : tier.color === 'yellow' ? 'warning' : 'danger'

  const Icon =
    tier.color === 'green' ? CheckCircle2 : tier.color === 'yellow' ? AlertTriangle : AlertCircle

  const iconContainerClasses =
    tier.color === 'green'
      ? 'border-status-success-border bg-status-success-soft text-status-success'
      : tier.color === 'yellow'
        ? 'border-status-warning-border bg-status-warning-soft text-status-warning'
        : 'border-status-danger-border bg-status-danger-soft text-status-danger'

  return (
    <section className="ds-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h3 className="text-base font-semibold text-fg">ATS Readiness Evaluation</h3>
          <p className="mt-0.5 text-xs text-fg-muted">
            Applicant tracking system parsing assessment based on document structure and formatting.
          </p>
        </div>
        <StatusBadge tone={badgeTone} showIcon>
          {tier.label}
        </StatusBadge>
      </div>

      <div className="mt-4 flex items-center gap-4">
        <div
          className={`flex size-13 shrink-0 items-center justify-center rounded-[var(--radius-card)] border ${iconContainerClasses}`}
        >
          <Icon className="size-6" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="ds-tabular text-3xl font-bold tracking-tight text-fg">
              {atsScore !== null && atsScore !== undefined ? `${atsScore}%` : '–'}
            </span>
            <span className="text-xs font-medium text-fg-muted">ATS Compatibility Score</span>
          </div>
          <p className="mt-1 text-xs leading-5 text-fg-secondary">{tier.description}</p>
        </div>
      </div>

      <div className="mt-6 border-t border-border-subtle pt-5">
        <h4 className="ds-tabular text-xs font-semibold tracking-wider text-fg-muted uppercase">
          ATS Improvement Suggestions ({atsRecs.length})
        </h4>
        {atsRecs.length === 0 ? (
          <p className="mt-2 text-xs text-fg-muted">
            No specific formatting or layout improvements needed for ATS parsing.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {atsRecs.map((rec) => (
              <div key={rec.id} className="ds-well p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-fg">{rec.title}</span>
                  <StatusBadge
                    showIcon
                    tone={
                      rec.priority === 'high'
                        ? 'danger'
                        : rec.priority === 'medium'
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    {rec.priority} priority
                  </StatusBadge>
                </div>
                <p className="mt-1.5 leading-5 text-fg-secondary">{rec.description}</p>
                {rec.suggestedAction ? (
                  <div className="mt-2.5 rounded-[var(--radius-control)] border border-border bg-surface p-2.5 font-mono text-[11px] leading-5 text-fg-secondary">
                    <strong className="text-fg">Action:</strong> {rec.suggestedAction}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
