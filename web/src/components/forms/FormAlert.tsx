import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import type { ReactNode } from 'react'

const toneConfig = {
  error: {
    icon: AlertCircle,
    classes: 'border-status-danger-border bg-status-danger-soft text-status-danger',
    iconClasses: 'text-status-danger',
    role: 'alert' as const,
  },
  success: {
    icon: CheckCircle2,
    classes: 'border-status-success-border bg-status-success-soft text-status-success',
    iconClasses: 'text-status-success',
    role: 'status' as const,
  },
  warning: {
    icon: AlertTriangle,
    classes: 'border-status-warning-border bg-status-warning-soft text-status-warning',
    iconClasses: 'text-status-warning',
    role: 'status' as const,
  },
  info: {
    icon: Info,
    classes: 'border-status-info-border bg-status-info-soft text-status-info',
    iconClasses: 'text-status-info',
    role: 'status' as const,
  },
} as const

type FormAlertTone = keyof typeof toneConfig

interface FormAlertProps {
  tone?: FormAlertTone
  title?: string
  children: ReactNode
}

export function FormAlert({ tone = 'error', title, children }: FormAlertProps) {
  const config = toneConfig[tone]
  const Icon = config.icon

  return (
    <div
      role={config.role}
      className={`flex items-start gap-3 rounded-[var(--radius-control)] border p-3.5 text-sm leading-6 ${config.classes}`}
    >
      <Icon className={`mt-0.5 size-4.5 shrink-0 ${config.iconClasses}`} aria-hidden="true" />
      <div className="min-w-0">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className={title ? 'mt-0.5' : ''}>{children}</div>
      </div>
    </div>
  )
}
