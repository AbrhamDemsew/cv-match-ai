import { CheckCircle2, AlertTriangle, AlertCircle } from 'lucide-react'
import { getAtsTier } from '../../lib/data-constants'
import { StatusBadge } from '../common/StatusBadge'
import type { Recommendation } from '../../types/data'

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

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">ATS Readiness Evaluation</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Automated applicant tracking system parsing readiness based on structure and formatting.
          </p>
        </div>
        <StatusBadge tone={badgeTone}>{tier.label}</StatusBadge>
      </div>

      <div className="mt-4 flex items-center gap-4">
        <div
          className={`flex size-14 shrink-0 items-center justify-center rounded-xl ${
            tier.color === 'green'
              ? 'bg-emerald-50 text-emerald-600'
              : tier.color === 'yellow'
                ? 'bg-amber-50 text-amber-600'
                : 'bg-rose-50 text-rose-600'
          }`}
        >
          <Icon className="size-8" />
        </div>
        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900">
              {atsScore !== null && atsScore !== undefined ? `${atsScore}%` : '–'}
            </span>
            <span className="text-xs font-medium text-slate-500">ATS Compatibility Score</span>
          </div>
          <p className="mt-1 text-xs text-slate-600">{tier.description}</p>
        </div>
      </div>

      {/* Actionable ATS Recommendations */}
      <div className="mt-6">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          ATS Improvement Suggestions ({atsRecs.length})
        </h4>
        {atsRecs.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            No specific formatting or layout improvements needed for ATS systems.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {atsRecs.map((rec) => (
              <div
                key={rec.id}
                className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">{rec.title}</span>
                  <StatusBadge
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
                <p className="mt-1 text-slate-600">{rec.description}</p>
                {rec.suggestedAction ? (
                  <div className="mt-2 rounded bg-white p-2 text-slate-700 border border-slate-200/60 font-mono text-[11px]">
                    <strong>Action:</strong> {rec.suggestedAction}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
