import { useId, type ReactNode } from 'react'

interface AuthCardProps {
  title: string
  description: string
  children: ReactNode
  footer?: ReactNode
}

export function AuthCard({ title, description, children, footer }: AuthCardProps) {
  const titleId = useId()

  return (
    <section
      aria-labelledby={titleId}
      className="ds-card rounded-[var(--radius-modal)] p-6 sm:p-8"
    >
      <h1
        id={titleId}
        className="text-2xl font-semibold tracking-tight text-fg text-balance"
      >
        {title}
      </h1>
      <p className="mt-1.5 text-sm leading-6 text-fg-muted">{description}</p>

      <div className="mt-6">{children}</div>

      {footer ? <div className="mt-6 border-t border-border-subtle pt-5">{footer}</div> : null}
    </section>
  )
}
