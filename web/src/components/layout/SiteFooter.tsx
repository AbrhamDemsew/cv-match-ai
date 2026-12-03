import {
  APP_DESCRIPTION,
  APP_NAME,
  APPWRITE_DOCS_URL,
} from '../../lib/constants'
import { Brand } from './Brand'

const copyrightYear = new Date().getFullYear()

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-md">
            <Brand />
            <p className="mt-3 text-sm leading-6 text-fg-muted">{APP_DESCRIPTION}</p>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <a
              href={APPWRITE_DOCS_URL}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-fg-secondary transition-colors duration-150 hover:text-accent-fg"
            >
              Appwrite docs
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </nav>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-border-subtle pt-6 text-xs text-fg-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {copyrightYear} {APP_NAME}
          </p>
          <p>Evidence-based CV compatibility analysis and private PDF reporting.</p>
        </div>
      </div>
    </footer>
  )
}
