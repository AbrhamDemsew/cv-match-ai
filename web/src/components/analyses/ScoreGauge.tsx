interface ScoreGaugeProps {
  score: number | null | undefined
  label: string
  subtitle?: string
  size?: 'sm' | 'md' | 'lg'
}

export function ScoreGauge({
  score,
  label,
  subtitle,
  size = 'md',
}: ScoreGaugeProps) {
  const hasScore = typeof score === 'number' && !Number.isNaN(score)
  const safeScore = hasScore ? Math.max(0, Math.min(100, score)) : 0

  let strokeColor = '#94a3b8' // slate-400
  let textColor = 'text-slate-500'
  let bgColor = 'text-slate-100'

  if (hasScore) {
    if (safeScore >= 80) {
      strokeColor = '#059669' // emerald-600
      textColor = 'text-emerald-700'
      bgColor = 'text-emerald-50'
    } else if (safeScore >= 60) {
      strokeColor = '#d97706' // amber-600
      textColor = 'text-amber-700'
      bgColor = 'text-amber-50'
    } else {
      strokeColor = '#e11d48' // rose-600
      textColor = 'text-rose-700'
      bgColor = 'text-rose-50'
    }
  }

  // Dimensions
  const dim = size === 'sm' ? 100 : size === 'lg' ? 180 : 140
  const strokeWidth = size === 'sm' ? 8 : size === 'lg' ? 14 : 10
  const radius = (dim - strokeWidth * 2) / 2
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - (safeScore / 100) * circumference

  return (
    <div className="flex flex-col items-center justify-center text-center">
      <div className="relative inline-flex items-center justify-center">
        <svg width={dim} height={dim} className="-rotate-90">
          <circle
            cx={dim / 2}
            cy={dim / 2}
            r={radius}
            fill="transparent"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className={bgColor}
          />
          <circle
            cx={dim / 2}
            cy={dim / 2}
            r={radius}
            fill="transparent"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={hasScore ? strokeDashoffset : circumference}
            strokeLinecap="round"
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <div className="absolute flex flex-col items-center justify-center">
          <span
            className={`font-bold tracking-tight ${
              size === 'sm' ? 'text-xl' : size === 'lg' ? 'text-4xl' : 'text-3xl'
            } ${textColor}`}
          >
            {hasScore ? `${safeScore}%` : '–'}
          </span>
        </div>
      </div>
      <div className="mt-2 text-sm font-semibold text-slate-800">{label}</div>
      {subtitle ? <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p> : null}
    </div>
  )
}
