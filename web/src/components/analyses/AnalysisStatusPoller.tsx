import { AlertCircle, Clock, Loader2, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

interface AnalysisStatusPollerProps {
  startedAt?: string
}

export function AnalysisStatusPoller({ startedAt }: AnalysisStatusPollerProps) {
  const [secondsElapsed, setSecondsElapsed] = useState(0)

  useEffect(() => {
    const startTime = startedAt ? new Date(startedAt).getTime() : Date.now()
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000)
      setSecondsElapsed(elapsed > 0 ? elapsed : 0)
    }, 1000)

    return () => clearInterval(interval)
  }, [startedAt])

  let stage = 'Reading and extracting CV PDF…'
  let stagePercent = 25
  if (secondsElapsed > 25) {
    stage = 'Finalizing deterministic score calculations and ATS evaluation…'
    stagePercent = 85
  } else if (secondsElapsed > 8) {
    stage = 'Evaluating requirement matches against job specifications…'
    stagePercent = 55
  }

  return (
    <div className="ds-card mx-auto max-w-lg p-7 text-center sm:p-8">
      <div className="mx-auto flex size-16 items-center justify-center rounded-[var(--radius-modal)] border border-accent-border bg-accent-soft text-accent-fg">
        <Loader2 className="size-8 animate-spin" aria-hidden="true" />
      </div>

      <h2 className="mt-5 text-xl font-semibold tracking-tight text-fg">
        Analysis in progress
      </h2>
      <p className="mt-2 text-sm leading-6 text-fg-muted">
        Evaluating extracted CV evidence against your role requirements and computing category scores.
      </p>

      <div className="ds-well mt-6 p-4 text-left">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-fg">
          <span>{stage}</span>
          <span className="ds-tabular flex shrink-0 items-center gap-1 font-mono text-fg-muted">
            <Clock className="size-3.5" aria-hidden="true" />
            {secondsElapsed}s
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Analysis progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={stagePercent}
          className="mt-3 h-2 w-full overflow-hidden rounded-full bg-hover"
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-700"
            style={{ width: `${stagePercent}%` }}
          />
        </div>
      </div>

      {secondsElapsed > 120 ? (
        <div className="mt-5 rounded-[var(--radius-card)] border border-status-warning-border bg-status-warning-soft p-4 text-left text-xs text-status-warning">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Taking longer than expected?</p>
              <p className="mt-1 leading-5">
                Server-side processing is still continuing safely. You can keep this page open or
                return to{' '}
                <Link to="/analyses" className="font-semibold underline hover:no-underline">
                  CV analyses
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-fg-muted">
        <ShieldCheck className="size-4 shrink-0 text-status-success" aria-hidden="true" />
        <span>Results persist automatically in your workspace history.</span>
      </div>
    </div>
  )
}
