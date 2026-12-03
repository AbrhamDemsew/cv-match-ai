import { Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../../hooks/use-auth'
import { getInitials } from '../../utils/user'
import { ButtonLink } from '../common/ButtonLink'
import { ThemeToggle } from '../common/ThemeToggle'
import { Brand } from './Brand'

const navigation = [
  { to: '/', label: 'Overview', end: true },
] as const

function navLinkClasses(isActive: boolean): string {
  return [
    'rounded-[var(--radius-control)] px-3 py-2 text-sm font-medium transition-colors duration-150',
    isActive
      ? 'bg-selected text-accent-fg font-semibold'
      : 'text-fg-secondary hover:bg-hover hover:text-fg',
  ].join(' ')
}

export function SiteHeader() {
  const { status, user, isAuthenticated } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    if (!mobileOpen) {
      return
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mobileOpen])

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-header-glass backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Brand />

        <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
          {navigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => navLinkClasses(isActive)}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          <ThemeToggle />
          {status === 'loading' ? (
            <div className="h-9 w-28 animate-pulse rounded-[var(--radius-control)] bg-surface-subtle" aria-hidden="true" />
          ) : isAuthenticated ? (
            <Link
              to="/dashboard"
              className="inline-flex h-9 items-center gap-2 rounded-[var(--radius-control)] border border-accent-border bg-accent-soft px-3 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-selected"
            >
              <span
                className="grid size-6 place-items-center rounded-full bg-brand-900 text-[11px] font-semibold text-white dark:bg-accent"
                aria-hidden="true"
              >
                {getInitials(user?.name, user?.email)}
              </span>
              Dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex h-9 items-center rounded-[var(--radius-control)] px-3 text-sm font-semibold text-fg-secondary transition-colors duration-150 hover:bg-hover hover:text-fg"
              >
                Sign in
              </Link>
              <ButtonLink to="/register" size="sm" className="h-9 px-3.5 text-sm">
                Create account
              </ButtonLink>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            className="grid size-9 cursor-pointer place-items-center rounded-[var(--radius-control)] border border-border bg-surface text-fg-secondary transition-colors duration-150 hover:bg-hover hover:text-fg"
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? (
              <X className="size-4.5" aria-hidden="true" />
            ) : (
              <Menu className="size-4.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div id="mobile-navigation" className="border-t border-border bg-surface md:hidden">
          <nav
            aria-label="Mobile navigation"
            className="mx-auto max-w-6xl space-y-1 px-4 py-4 sm:px-6"
          >
            {navigation.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => `block ${navLinkClasses(isActive)}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="mx-auto max-w-6xl space-y-2 border-t border-border-subtle px-4 py-4 sm:px-6">
            {status === 'loading' ? (
              <p className="text-sm text-fg-muted">Checking your session…</p>
            ) : isAuthenticated ? (
              <ButtonLink to="/dashboard" className="w-full">
                Open dashboard
              </ButtonLink>
            ) : (
              <>
                <ButtonLink to="/login" variant="secondary" className="w-full">
                  Sign in
                </ButtonLink>
                <ButtonLink to="/register" className="w-full">
                  Create account
                </ButtonLink>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  )
}
