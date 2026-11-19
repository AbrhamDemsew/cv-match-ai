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
        className={`inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900 ${className}`}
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
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                isSelected
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="size-3.5" aria-hidden="true" />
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
      className={`inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-2xs transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-brand-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 ${className}`}
    >
      {isDark ? (
        <Sun className="size-4.5 text-amber-400 transition-transform hover:rotate-45" aria-hidden="true" />
      ) : (
        <Moon className="size-4.5 text-slate-600 transition-transform hover:-rotate-12" aria-hidden="true" />
      )}
    </button>
  )
}
