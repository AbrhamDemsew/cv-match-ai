import {
  BarChart3,
  BriefcaseBusiness,
  FileSearch,
  FileText,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../../hooks/use-auth'
import { useProfile } from '../../hooks/use-profile'
import { getInitials } from '../../utils/user'
import { Button } from '../common/Button'
import { StatusBadge } from '../common/StatusBadge'
import { Brand } from '../layout/Brand'

const navigationGroups = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/resumes', label: 'CV library', icon: FileText, end: false },
      { to: '/jobs', label: 'Job opportunities', icon: BriefcaseBusiness, end: false },
    ],
  },
  {
    label: 'Evaluations',
    items: [
      { to: '/analyses', label: 'CV analyses', icon: BarChart3, end: false },
      { to: '/reports', label: 'PDF reports', icon: FileSearch, end: false },
    ],
  },
  {
    label: 'Account',
    items: [
      { to: '/settings', label: 'Profile & settings', icon: UserRound, end: false },
    ],
  },
] as const

interface DashboardSidebarProps {
  showBrand?: boolean
  collapsed?: boolean
  onToggleCollapse?: () => void
  onNavigate?: () => void
  onLogout: () => void
  logoutError: string | null
}

export function DashboardSidebar({
  showBrand = true,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
  onLogout,
  logoutError,
}: DashboardSidebarProps) {
  const { user, isLoggingOut } = useAuth()
  const { profile } = useProfile()
  const displayName =
    profile?.displayName || user?.name.trim() || user?.email || 'Your account'

  return (
    <div className="flex h-full flex-col bg-sidebar text-fg">
      {showBrand ? (
        <div
          className={`flex h-16 shrink-0 items-center border-b border-border ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <Brand compact={collapsed} />
          {onToggleCollapse && !collapsed ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="grid size-8 cursor-pointer place-items-center rounded-[var(--radius-control)] text-fg-muted transition-colors duration-150 hover:bg-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-focus"
            >
              <PanelLeftClose className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}

      {collapsed && onToggleCollapse ? (
        <div className="flex justify-center border-b border-border py-2.5">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="grid size-8 cursor-pointer place-items-center rounded-[var(--radius-control)] text-fg-muted transition-colors duration-150 hover:bg-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-focus"
          >
            <PanelLeftOpen className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <nav
        aria-label="Workspace navigation"
        className={`flex-1 space-y-5 overflow-y-auto py-4 ${collapsed ? 'px-2' : 'px-3'}`}
      >
        {navigationGroups.map((group) => (
          <div key={group.label}>
            {!collapsed ? (
              <p className="px-3 text-[11px] font-semibold tracking-wider text-fg-muted uppercase">
                {group.label}
              </p>
            ) : (
              <div className="mx-2 mb-1.5 border-t border-border-subtle first:hidden" aria-hidden="true" />
            )}

            <div className={`${!collapsed ? 'mt-1.5' : ''} space-y-0.5`}>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    `group relative flex items-center rounded-[var(--radius-control)] text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-focus ${
                      collapsed ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2'
                    } ${
                      isActive
                        ? 'bg-selected font-semibold text-accent-fg'
                        : 'text-fg-secondary hover:bg-hover hover:text-fg'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && !collapsed ? (
                        <span
                          className="absolute left-0 h-5 w-0.5 rounded-r-full bg-accent"
                          aria-hidden="true"
                        />
                      ) : null}
                      <item.icon
                        className={`size-4 shrink-0 ${
                          isActive ? 'text-accent-fg' : 'text-fg-muted group-hover:text-fg'
                        }`}
                        aria-hidden="true"
                      />
                      {!collapsed ? <span className="truncate">{item.label}</span> : null}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className={`shrink-0 border-t border-border ${collapsed ? 'p-2.5' : 'p-3.5'}`}>
        {!collapsed ? (
          <div className="rounded-[var(--radius-card)] border border-border bg-surface-subtle p-3">
            <div className="flex items-center gap-2.5">
              <span
                className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-900 text-xs font-semibold text-white dark:bg-accent"
                aria-hidden="true"
              >
                {getInitials(displayName, user?.email)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-fg">{displayName}</p>
                <p className="truncate text-xs text-fg-muted">{user?.email}</p>
              </div>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <StatusBadge tone={user?.emailVerification ? 'success' : 'warning'} showIcon>
                {user?.emailVerification ? 'Verified' : 'Unverified'}
              </StatusBadge>
            </div>
          </div>
        ) : (
          <div className="mb-2 flex justify-center">
            <span
              className="grid size-9 place-items-center rounded-full bg-brand-900 text-xs font-semibold text-white dark:bg-accent"
              title={`${displayName}${user?.email ? ` (${user.email})` : ''}`}
              aria-hidden="true"
            >
              {getInitials(displayName, user?.email)}
            </span>
          </div>
        )}

        {logoutError && !collapsed ? (
          <p className="mt-2.5 text-xs leading-5 text-status-danger" role="alert">
            {logoutError}
          </p>
        ) : null}

        {collapsed ? (
          <button
            type="button"
            onClick={onLogout}
            disabled={isLoggingOut}
            title="Sign out"
            aria-label="Sign out"
            className="grid h-9 w-full cursor-pointer place-items-center rounded-[var(--radius-control)] border border-border bg-surface text-fg-secondary transition-colors duration-150 hover:bg-hover hover:text-fg disabled:cursor-not-allowed disabled:opacity-55"
          >
            <LogOut className="size-4" aria-hidden="true" />
          </button>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            fullWidth
            isLoading={isLoggingOut}
            onClick={onLogout}
            className="mt-2.5 h-9"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Sign out
          </Button>
        )}
      </div>
    </div>
  )
}
