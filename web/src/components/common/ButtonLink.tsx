import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

const variantClasses = {
  primary:
    'bg-accent text-on-accent shadow-surface hover:bg-accent-hover active:bg-accent-active',
  secondary:
    'border border-border-control bg-surface-elevated text-fg shadow-surface hover:bg-hover hover:border-border-hover active:bg-active',
  ghost:
    'text-fg-secondary hover:bg-hover hover:text-fg active:bg-active',
} as const

const sizeClasses = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
} as const

export type ButtonLinkVariant = keyof typeof variantClasses
export type ButtonLinkSize = keyof typeof sizeClasses

interface ButtonLinkProps {
  to: string
  variant?: ButtonLinkVariant
  size?: ButtonLinkSize
  className?: string
  children: ReactNode
}

export function ButtonLink({
  to,
  variant = 'primary',
  size = 'md',
  className = '',
  children,
}: ButtonLinkProps) {
  return (
    <Link
      to={to}
      className={`inline-flex shrink-0 items-center justify-center rounded-[var(--radius-control)] font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
    >
      {children}
    </Link>
  )
}
