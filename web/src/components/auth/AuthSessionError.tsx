import { AlertTriangle, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../common/Button'
import { ThemeToggle } from '../common/ThemeToggle'
import { Brand } from '../layout/Brand'

interface AuthSessionErrorProps {
  message: string
  onRetry: () => Promise<void>
}

export function AuthSessionError({ message, onRetry }: AuthSessionErrorProps) {
  const [isRetrying, setIsRetrying] = useState(false)

  async function handleRetry() {
    setIsRetrying(true)
    try {
      await onRetry()
    } finally {
      setIsRetrying(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-fg">
      <header className="border-b border-border bg-header-glass backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Brand />
          <ThemeToggle />
        </div>
      </header>

      <main className="grid flex-1 place-items-center px-4 py-12">
        <div className="ds-card w-full max-w-lg rounded-[var(--radius-modal)] p-7 sm:p-8">
          <span className="grid size-11 place-items-center rounded-[var(--radius-card)] border border-status-warning-border bg-status-warning-soft text-status-warning">
            <AlertTriangle className="size-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-fg">
            We could not verify your session
          </h1>
          <p className="mt-2 text-sm leading-6 text-fg-secondary" role="alert">
            {message}
          </p>
          <p className="mt-3 text-sm leading-6 text-fg-muted">
            Your account has not been changed. Retry the check, or inspect the system configuration
            before signing in again.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Button onClick={() => void handleRetry()} isLoading={isRetrying}>
              <RefreshCw className="size-4" aria-hidden="true" />
              Retry session check
            </Button>
          </div>
        </div>
      </main>
    </div>
  )
}
