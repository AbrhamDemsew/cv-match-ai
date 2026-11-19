import { useCallback, useEffect, useState } from 'react'
import {
  applyTheme,
  getStoredTheme,
  resolveTheme,
  setStoredTheme,
  type ThemeMode,
} from '../lib/theme'

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(() => getStoredTheme())
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() =>
    resolveTheme(getStoredTheme()),
  )

  useEffect(() => {
    function handleChange() {
      const current = getStoredTheme()
      setThemeState(current)
      setResolvedTheme(resolveTheme(current))
    }

    if (typeof window === 'undefined') return

    window.addEventListener('cvmatch-theme-change', handleChange)
    window.addEventListener('storage', handleChange)

    let media: MediaQueryList | null = null
    const handleMediaChange = () => {
      if (getStoredTheme() === 'system') {
        const active = applyTheme('system')
        setResolvedTheme(active)
      }
    }

    if (typeof window.matchMedia === 'function') {
      media = window.matchMedia('(prefers-color-scheme: dark)')
      media.addEventListener('change', handleMediaChange)
    }

    // Apply initially
    applyTheme(getStoredTheme())

    return () => {
      window.removeEventListener('cvmatch-theme-change', handleChange)
      window.removeEventListener('storage', handleChange)
      media?.removeEventListener('change', handleMediaChange)
    }
  }, [])

  const setTheme = useCallback((newTheme: ThemeMode) => {
    setStoredTheme(newTheme)
    const resolved = applyTheme(newTheme)
    setThemeState(newTheme)
    setResolvedTheme(resolved)
  }, [])

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark'
    setTheme(next)
  }, [resolvedTheme, setTheme])

  return { theme, resolvedTheme, setTheme, toggleTheme }
}
