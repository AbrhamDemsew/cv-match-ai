import { FileSearch } from 'lucide-react'
import { Link } from 'react-router-dom'
import { APP_NAME } from '../../lib/constants'

interface BrandProps {
  compact?: boolean
  className?: string
}

export function Brand({ compact = false, className = '' }: BrandProps) {
  return (
    <Link
      to="/"
      aria-label={`${APP_NAME} home`}
      className={`inline-flex items-center gap-2.5 rounded-[var(--radius-control)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${className}`}
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-control)] bg-brand-900 text-white shadow-surface dark:bg-accent">
        <FileSearch className="size-4.5" aria-hidden="true" />
      </span>
      {!compact ? (
        <span className="text-base font-semibold tracking-tight text-fg whitespace-nowrap">
          CVMatch <span className="text-accent-fg">AI</span>
        </span>
      ) : null}
    </Link>
  )
}
