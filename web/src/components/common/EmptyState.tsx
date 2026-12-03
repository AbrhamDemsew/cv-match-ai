import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="rounded-[var(--radius-card)] border border-dashed border-border-control bg-surface px-6 py-12 text-center shadow-surface">
      <span className="mx-auto grid size-12 place-items-center rounded-[var(--radius-card)] border border-accent-border bg-accent-soft text-accent-fg">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <h2 className="mt-4 text-base font-semibold tracking-tight text-fg sm:text-lg">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-fg-muted">{description}</p>
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
    </div>
  )
}
