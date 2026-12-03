import { ArrowLeft, LayoutDashboard } from 'lucide-react'
import { ButtonLink } from '../../components/common/ButtonLink'
import { useAuth } from '../../hooks/use-auth'
import { usePageTitle } from '../../hooks/use-page-title'

export function NotFoundPage() {
  usePageTitle('Page not found')
  const { isAuthenticated } = useAuth()

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-start px-4 py-20 sm:px-6 lg:px-8">
      <p className="text-xs font-semibold tracking-wider text-accent-fg uppercase">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
        Page not found
      </h1>
      <p className="mt-4 text-base leading-7 text-fg-muted">
        The page you requested does not exist. Return to the public overview or open your workspace
        if you are signed in.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <ButtonLink to="/" variant="secondary">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to overview
        </ButtonLink>
        {isAuthenticated ? (
          <ButtonLink to="/dashboard">
            <LayoutDashboard className="size-4" aria-hidden="true" />
            Open dashboard
          </ButtonLink>
        ) : null}
      </div>
    </div>
  )
}
