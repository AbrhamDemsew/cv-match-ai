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

  let strokeColor = 'var(--chart-axis)'
  let textColorClass = 'text-fg-muted'

  if (hasScore) {
    if (safeScore >= 80) {
      strokeColor = 'var(--status-success-solid)'
      textColorClass = 'text-status-success'
    } else if (safeScore >= 60) {
      strokeColor = 'var(--status-warning-solid)'
      textColorClass = 'text-status-warning'
    } else {
      strokeColor = 'var(--status-danger-solid)'
      textColorClass = 'text-status-danger'
    }
  }

  const dim = size === 'sm' ? 100 : size === 'lg' ? 176 : 136
  const strokeWidth = size === 'sm' ? 8 : size === 'lg' ? 13 : 10
  const radius = (dim - strokeWidth * 2) / 2
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - (safeScore / 100) * circumference

  return (
    <div className="flex flex-col items-center justify-center text-center">
      <div className="relative inline-flex items-center justify-center">
        <svg
          width={dim}
          height={dim}
          className="-rotate-90"
          role="img"
          aria-label={`${label}: ${hasScore ? `${safeScore}%` : 'unavailable'}`}
        >
          <circle
            cx={dim / 2}
            cy={dim / 2}
            r={radius}
            fill="transparent"
            stroke="var(--chart-track)"
            strokeWidth={strokeWidth}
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
            className={`ds-tabular font-bold tracking-tight ${
              size === 'sm' ? 'text-xl' : size === 'lg' ? 'text-4xl' : 'text-3xl'
            } ${textColorClass}`}
          >
            {hasScore ? `${safeScore}%` : '–'}
          </span>
        </div>
      </div>
      <div className="mt-2.5 text-sm font-semibold text-fg">{label}</div>
      {subtitle ? <p className="mt-0.5 text-xs text-fg-muted">{subtitle}</p> : null}
    </div>
  )
}
