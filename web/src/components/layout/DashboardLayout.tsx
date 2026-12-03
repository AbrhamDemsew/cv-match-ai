import {
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  UserRound,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/use-auth'
import { useProfile } from '../../hooks/use-profile'
import { getAuthErrorMessage } from '../../lib/auth-errors'
import { getInitials } from '../../utils/user'
import { StatusBadge } from '../common/StatusBadge'
import { ThemeToggle } from '../common/ThemeToggle'
import { DashboardSidebar } from '../dashboard/DashboardSidebar'
import { Brand } from '../layout/Brand'
import { SkipLink } from '../layout/SkipLink'

interface RouteBreadcrumb {
  sectionLabel: string
  sectionTo: string
  detailLabel?: string
}

function getWorkspaceBreadcrumb(pathname: string): RouteBreadcrumb {
  if (pathname === '/dashboard') {
    return { sectionLabel: 'Overview', sectionTo: '/dashboard' }
  }
  if (pathname === '/resumes/new') {
    return { sectionLabel: 'CV library', sectionTo: '/resumes', detailLabel: 'Upload CV' }
  }
  if (pathname.startsWith('/resumes')) {
    return { sectionLabel: 'CV library', sectionTo: '/resumes' }
  }
  if (pathname === '/jobs/new') {
    return { sectionLabel: 'Job opportunities', sectionTo: '/jobs', detailLabel: 'Add job' }
  }
  if (/^\/jobs\/[^/]+\/edit$/.test(pathname)) {
    return { sectionLabel: 'Job opportunities', sectionTo: '/jobs', detailLabel: 'Edit job' }
  }
  if (/^\/jobs\/[^/]+$/.test(pathname)) {
    return { sectionLabel: 'Job opportunities', sectionTo: '/jobs', detailLabel: 'Job details' }
  }
  if (pathname.startsWith('/jobs')) {
    return { sectionLabel: 'Job opportunities', sectionTo: '/jobs' }
  }
  if (pathname === '/analyses/new') {
    return { sectionLabel: 'CV analyses', sectionTo: '/analyses', detailLabel: 'New analysis' }
  }
  if (/^\/analyses\/[^/]+$/.test(pathname)) {
    return {
      sectionLabel: 'CV analyses',
      sectionTo: '/analyses',
      detailLabel: 'Analysis results',
    }
  }
  if (pathname.startsWith('/analyses')) {
    return { sectionLabel: 'CV analyses', sectionTo: '/analyses' }
  }
  if (pathname.startsWith('/reports')) {
    return { sectionLabel: 'PDF reports', sectionTo: '/reports' }
  }
  if (pathname.startsWith('/settings')) {
    return { sectionLabel: 'Profile & settings', sectionTo: '/settings' }
  }
  return { sectionLabel: 'Workspace', sectionTo: '/dashboard' }
}

export function DashboardLayout() {
  const { user, logout, isLoggingOut } = useAuth()
  const { profile } = useProfile()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileOpenPath, setMobileOpenPath] = useState<string | null>(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [profileMenuOpenPath, setProfileMenuOpenPath] = useState<string | null>(null)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const profileMenuRef = useRef<HTMLDivElement>(null)

  const mobileOpen = mobileOpenPath === location.pathname
  const profileMenuOpen = profileMenuOpenPath === location.pathname

  const displayName =
    profile?.displayName || user?.name.trim() || user?.email || 'Your account'
  const breadcrumb = getWorkspaceBreadcrumb(location.pathname)

  useEffect(() => {
    if (!mobileOpen) {
      return
    }

    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileOpenPath(null)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = originalOverflow
    }
  }, [mobileOpen])

  useEffect(() => {
    if (!profileMenuOpen) {
      return
    }

    function handleClickOutside(event: MouseEvent) {
      if (
        profileMenuRef.current &&
        event.target instanceof Node &&
        !profileMenuRef.current.contains(event.target)
      ) {
        setProfileMenuOpenPath(null)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setProfileMenuOpenPath(null)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [profileMenuOpen])

  async function handleLogout() {
    setLogoutError(null)
    setProfileMenuOpenPath(null)

    try {
      await logout()
      navigate('/login', { replace: true, state: { signedOut: true } })
    } catch (error) {
      setLogoutError(getAuthErrorMessage(error))
    }
  }

  return (
    <div className="min-h-dvh bg-canvas text-fg">
      <SkipLink targetId="main-content" />

      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden border-r border-border bg-sidebar transition-[width] duration-200 lg:block ${
          sidebarCollapsed ? 'w-[4.5rem]' : 'w-[var(--width-sidebar)]'
        }`}
      >
        <DashboardSidebar
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((value) => !value)}
          onLogout={() => void handleLogout()}
          logoutError={logoutError}
        />
      </aside>

      <div
        className={`transition-[padding-left] duration-200 ${
          sidebarCollapsed ? 'lg:pl-[4.5rem]' : 'lg:pl-[var(--width-sidebar)]'
        }`}
      >
        <header className="sticky top-0 z-30 border-b border-border bg-header-glass backdrop-blur-md">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setMobileOpenPath((openPath) =>
                    openPath === location.pathname ? null : location.pathname,
                  )
                }
                className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-[var(--radius-control)] border border-border bg-surface text-fg-secondary transition-colors duration-150 hover:bg-hover hover:text-fg lg:hidden"
                aria-expanded={mobileOpen}
                aria-controls="dashboard-mobile-navigation"
                aria-label={mobileOpen ? 'Close workspace menu' : 'Open workspace menu'}
              >
                {mobileOpen ? (
                  <X className="size-4.5" aria-hidden="true" />
                ) : (
                  <Menu className="size-4.5" aria-hidden="true" />
                )}
              </button>

              <div className="lg:hidden">
                <Brand />
              </div>

              <nav
                aria-label="Workspace path"
                className="hidden min-w-0 items-center gap-1.5 text-sm lg:flex"
              >
                <Link
                  to={breadcrumb.sectionTo}
                  className={`truncate rounded px-1.5 py-0.5 transition-colors duration-150 hover:bg-hover ${
                    breadcrumb.detailLabel
                      ? 'font-medium text-fg-muted hover:text-fg'
                      : 'font-semibold text-fg'
                  }`}
                >
                  {breadcrumb.sectionLabel}
                </Link>
                {breadcrumb.detailLabel ? (
                  <>
                    <ChevronRight className="size-3.5 shrink-0 text-fg-disabled" aria-hidden="true" />
                    <span className="truncate font-semibold text-fg">
                      {breadcrumb.detailLabel}
                    </span>
                  </>
                ) : null}
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <ThemeToggle />

              <div ref={profileMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setProfileMenuOpenPath((openPath) =>
                      openPath === location.pathname ? null : location.pathname,
                    )
                  }
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  aria-label="Account menu"
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface pr-2.5 pl-1.5 text-sm font-medium text-fg shadow-surface transition-colors duration-150 hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <span
                    className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-900 text-[11px] font-semibold text-white dark:bg-accent"
                    aria-hidden="true"
                  >
                    {getInitials(displayName, user?.email)}
                  </span>
                  <span className="hidden max-w-[9rem] truncate text-xs font-semibold text-fg sm:inline">
                    {displayName}
                  </span>
                  <ChevronDown className="size-3.5 text-fg-muted" aria-hidden="true" />
                </button>

                {profileMenuOpen ? (
                  <div
                    role="menu"
                    aria-label="Account options"
                    className="absolute right-0 z-50 mt-2 w-64 rounded-[var(--radius-card)] border border-border bg-surface-elevated p-2 shadow-[var(--shadow-elevated)]"
                  >
                    <div className="border-b border-border-subtle px-2.5 py-2">
                      <p className="truncate text-sm font-semibold text-fg">{displayName}</p>
                      <p className="truncate text-xs text-fg-muted">{user?.email}</p>
                      <div className="mt-2">
                        <StatusBadge tone={user?.emailVerification ? 'success' : 'warning'} showIcon>
                          {user?.emailVerification ? 'Email verified' : 'Email unverified'}
                        </StatusBadge>
                      </div>
                    </div>

                    <div className="mt-1 space-y-0.5">
                      <Link
                        to="/settings"
                        role="menuitem"
                        onClick={() => setProfileMenuOpenPath(null)}
                        className="flex items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 text-sm text-fg-secondary transition-colors duration-150 hover:bg-hover hover:text-fg"
                      >
                        <UserRound className="size-4 text-fg-muted" aria-hidden="true" />
                        Profile &amp; settings
                      </Link>
                    </div>

                    <div className="mt-1 border-t border-border-subtle pt-1">
                      <button
                        type="button"
                        role="menuitem"
                        disabled={isLoggingOut}
                        onClick={() => void handleLogout()}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 text-left text-sm font-medium text-status-danger transition-colors duration-150 hover:bg-status-danger-soft disabled:cursor-not-allowed disabled:opacity-55"
                      >
                        <LogOut className="size-4 shrink-0" aria-hidden="true" />
                        Sign out
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </header>

        {mobileOpen ? (
          <div
            className="fixed inset-0 z-50 lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation drawer"
          >
            <div
              className="fixed inset-0 bg-backdrop backdrop-blur-[2px]"
              onClick={() => setMobileOpenPath(null)}
            />
            <div
              id="dashboard-mobile-navigation"
              className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-border bg-sidebar shadow-[var(--shadow-modal)]"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
                <Brand />
                <button
                  type="button"
                  onClick={() => setMobileOpenPath(null)}
                  aria-label="Close workspace menu"
                  className="grid size-8 cursor-pointer place-items-center rounded-[var(--radius-control)] text-fg-muted transition-colors duration-150 hover:bg-hover hover:text-fg"
                >
                  <X className="size-4.5" aria-hidden="true" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                <DashboardSidebar
                  showBrand={false}
                  onNavigate={() => setMobileOpenPath(null)}
                  onLogout={() => void handleLogout()}
                  logoutError={logoutError}
                />
              </div>
            </div>
          </div>
        ) : null}

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl px-4 py-6 focus:outline-none sm:px-6 sm:py-8 lg:px-8"
        >
          <Outlet />
        </main>
      </div>
    </div>
  )
}
