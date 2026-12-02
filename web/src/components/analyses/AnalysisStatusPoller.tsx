import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, Clock, ShieldCheck, Sparkles, AlertCircle } from 'lucide-react'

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

  let stage = 'Reading and extracting CV PDF...'
  let stagePercent = 25
  if (secondsElapsed > 25) {
    stage = 'Finalizing deterministic score calculations & ATS evaluation...'
    stagePercent = 85
  } else if (secondsElapsed > 8) {
    stage = 'Analyzing requirement matches against job specifications...'
    stagePercent = 55
  }

  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <div className="relative mx-auto flex size-20 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
        <Loader2 className="size-10 animate-spin text-brand-700" />
        <Sparkles className="absolute -top-1 -right-1 size-5 text-amber-500 animate-pulse" />
      </div>

      <h2 className="mt-5 text-xl font-bold tracking-tight text-slate-900">
        Analysis in Progress
      </h2>
      <p className="mt-2 text-sm text-slate-600">
        Google Gemini and our deterministic scoring engine are evaluating your CV against the job requirements.
      </p>

      {/* Progress Bar & Stage */}
      <div className="mt-6 rounded-xl bg-slate-50 p-4 border border-slate-100">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
          <span>{stage}</span>
          <span className="flex items-center gap-1 text-slate-500 font-mono">
            <Clock className="size-3.5" />
            {secondsElapsed}s
          </span>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-brand-600 transition-all duration-700"
            style={{ width: `${stagePercent}%` }}
          />
        </div>
      </div>

      {secondsElapsed > 120 && (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-left text-xs text-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="size-4 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-900">Taking longer than expected?</p>
              <p className="mt-1 text-amber-800 leading-relaxed">
                Background processing is still continuing safely on the server. You can keep this page open, or view your ongoing and completed evaluations on the{' '}
                <Link to="/analyses" className="font-semibold text-brand-700 underline hover:text-brand-800">
                  Analyses
                </Link>{' '}
                page.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-500">
        <ShieldCheck className="size-4 text-emerald-600" />
        <span>Safe server-side execution. If you refresh, results will appear in your history.</span>
      </div>
    </div>
  )
}
