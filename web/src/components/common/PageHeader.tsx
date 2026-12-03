import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export interface BreadcrumbItem {
  label: string
  to?: string
}

interface PageHeaderProps {
  eyebrow?: string
  title: string
  description: string
  actions?: ReactNode
  breadcrumbs?: readonly BreadcrumbItem[]
  className?: string
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  breadcrumbs,
  className = '',
}: PageHeaderProps) {
  return (
    <header
      className={`border-b border-border pb-6 ${className}`}
    >
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-fg-muted">
          {breadcrumbs.map((crumb, index) => (
            <span key={`${crumb.label}-${index}`} className="inline-flex items-center gap-1.5">
              {index > 0 ? <ChevronRight className="size-3.5 text-fg-disabled" aria-hidden="true" /> : null}
              {crumb.to ? (
                <Link
                  to={crumb.to}
                  className="font-medium transition-colors hover:text-fg"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span className="font-medium text-fg-secondary">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      ) : null}

      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          {eyebrow ? (
            <p className="text-xs font-semibold tracking-wider text-accent-fg uppercase">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-fg text-balance sm:text-3xl">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-fg-muted sm:text-base sm:leading-7">
            {description}
          </p>
        </div>

        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  )
}
