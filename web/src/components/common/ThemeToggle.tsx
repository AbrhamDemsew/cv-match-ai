import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme } from '../../hooks/use-theme'
import type { ThemeMode } from '../../lib/theme'

interface ThemeToggleProps {
  variant?: 'button' | 'segmented'
  className?: string
}

export function ThemeToggle({ variant = 'button', className = '' }: ThemeToggleProps) {
  const { theme, resolvedTheme, setTheme, toggleTheme } = useTheme()

  if (variant === 'segmented') {
    const options: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
      { mode: 'light', label: 'Light', icon: Sun },
      { mode: 'dark', label: 'Dark', icon: Moon },
      { mode: 'system', label: 'System', icon: Monitor },
    ]

    return (
      <div
        role="group"
        aria-label="Theme selection"
        className={`inline-flex rounded-[var(--radius-control)] border border-border bg-surface-subtle p-1 ${className}`}
      >
        {options.map((opt) => {
          const Icon = opt.icon
          const isSelected = theme === opt.mode
          return (
            <button
              key={opt.mode}
              type="button"
              onClick={() => setTheme(opt.mode)}
              aria-pressed={isSelected}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 ${
                isSelected
                  ? 'border-border bg-surface text-fg shadow-surface'
                  : 'border-transparent text-fg-muted hover:text-fg'
              }`}
            >
              <Icon className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{opt.label}</span>
            </button>
          )
        })}
      </div>
    )
  }

  const isDark = resolvedTheme === 'dark'
  const nextLabel = isDark ? 'Switch to light mode' : 'Switch to dark mode'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={nextLabel}
      title={nextLabel}
      className={`inline-flex size-9 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-border bg-surface text-fg-secondary shadow-surface transition-colors duration-150 hover:bg-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${className}`}
    >
      {isDark ? (
        <Sun className="size-4 text-status-warning" aria-hidden="true" />
      ) : (
        <Moon className="size-4 text-fg-secondary" aria-hidden="true" />
      )}
    </button>
  )
}
