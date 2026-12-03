import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import type { ReactNode } from 'react'

const toneClasses = {
  success:
    'bg-status-success-soft text-status-success border-status-success-border',
  warning:
    'bg-status-warning-soft text-status-warning border-status-warning-border',
  danger:
    'bg-status-danger-soft text-status-danger border-status-danger-border',
  info:
    'bg-status-info-soft text-status-info border-status-info-border',
  neutral:
    'bg-surface-subtle text-fg-secondary border-border',
} as const

const toneIcons = {
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: AlertCircle,
  info: Info,
  neutral: null,
} as const

export type StatusTone = keyof typeof toneClasses

interface StatusBadgeProps {
  tone: StatusTone
  showIcon?: boolean
  className?: string
  children: ReactNode
}

export function StatusBadge({
  tone,
  showIcon = false,
  className = '',
  children,
}: StatusBadgeProps) {
  const Icon = showIcon ? toneIcons[tone] : null

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5 ${toneClasses[tone]} ${className}`}
    >
      {Icon ? <Icon className="size-3 shrink-0" aria-hidden="true" /> : null}
      {children}
    </span>
  )
}
