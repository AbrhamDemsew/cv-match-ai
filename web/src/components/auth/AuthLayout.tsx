import { BadgeCheck, LockKeyhole, ShieldCheck } from 'lucide-react'
import { Link, Outlet } from 'react-router-dom'
import { ThemeToggle } from '../common/ThemeToggle'
import { Brand } from '../layout/Brand'
import { SkipLink } from '../layout/SkipLink'

const assurances = [
  {
    icon: ShieldCheck,
    text: 'Sessions are managed securely via the Appwrite Web SDK.',
  },
  {
    icon: LockKeyhole,
    text: 'Protected routes keep private CVs, jobs, analyses, and reports behind an active session.',
  },
  {
    icon: BadgeCheck,
    text: 'Owner-scoped table and storage rules ensure your records remain private to your account.',
  },
] as const

const copyrightYear = new Date().getFullYear()

export function AuthLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-fg">
      <SkipLink targetId="auth-main-content" />

      <header className="sticky top-0 z-30 border-b border-border bg-header-glass backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Brand />
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              to="/"
              className="rounded-[var(--radius-control)] px-2.5 py-1.5 text-sm font-medium text-fg-secondary transition-colors duration-150 hover:bg-hover hover:text-fg"
            >
              Back to overview
            </Link>
          </div>
        </div>
      </header>

      <main
        id="auth-main-content"
        tabIndex={-1}
        className="mx-auto grid w-full max-w-6xl flex-1 gap-10 px-4 py-10 focus:outline-none sm:px-6 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-center lg:gap-16 lg:px-8 lg:py-16"
      >
        <aside className="hidden lg:block">
          <p className="text-xs font-semibold tracking-wider text-accent-fg uppercase">
            Secure account access
          </p>
          <h2 className="mt-2.5 max-w-lg text-3xl font-semibold tracking-tight text-fg text-balance">
            Your private CV analysis workspace.
          </h2>
          <p className="mt-3.5 max-w-lg text-base leading-7 text-fg-muted">
            Sign in to upload CVs, organize role requirements, run explainable compatibility
            evaluations, and export structured PDF reports.
          </p>

          <ul className="mt-8 space-y-4">
            {assurances.map((item) => (
              <li key={item.text} className="flex gap-3 text-sm leading-6 text-fg-secondary">
                <span className="grid size-9 shrink-0 place-items-center rounded-[var(--radius-control)] border border-border bg-surface text-accent-fg shadow-surface">
                  <item.icon className="size-4" aria-hidden="true" />
                </span>
                <span className="pt-1.5">{item.text}</span>
              </li>
            ))}
          </ul>

          <p className="ds-card mt-8 max-w-lg p-4 text-xs leading-5 text-fg-muted">
            All document parsing, Gemini requirement evaluation, and PDF generation run inside
            authenticated Appwrite server functions — API keys never reach the browser.
          </p>
        </aside>

        <div className="w-full max-w-md justify-self-center lg:max-w-none">
          <Outlet />
        </div>
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-fg-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© {copyrightYear} CVMatch AI</p>
          <p>Private CV evaluation workspace</p>
        </div>
      </footer>
    </div>
  )
}
