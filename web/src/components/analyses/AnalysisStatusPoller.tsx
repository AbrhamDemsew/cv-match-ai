import { useEffect, useState } from 'react'
import { Loader2, Clock, ShieldCheck, Sparkles } from 'lucide-react'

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

      <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-500">
        <ShieldCheck className="size-4 text-emerald-600" />
        <span>Safe server-side execution. If you refresh, results will appear in your history.</span>
      </div>
    </div>
  )
}
