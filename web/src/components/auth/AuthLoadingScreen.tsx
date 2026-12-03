import { Loader2 } from 'lucide-react'
import { Brand } from '../layout/Brand'

interface AuthLoadingScreenProps {
  title?: string
  description?: string
}

export function AuthLoadingScreen({
  title = 'Checking your session…',
  description = 'This only takes a moment.',
}: AuthLoadingScreenProps) {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 text-fg">
      <div className="flex flex-col items-center text-center" role="status" aria-live="polite">
        <Brand />
        <Loader2 className="mt-8 size-6 animate-spin text-accent-fg" aria-hidden="true" />
        <p className="mt-4 text-sm font-medium text-fg-secondary">{title}</p>
        <p className="mt-1 text-sm text-fg-muted">{description}</p>
      </div>
    </div>
  )
}
