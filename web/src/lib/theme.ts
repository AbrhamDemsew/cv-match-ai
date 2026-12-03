export type ThemeMode = 'light' | 'dark' | 'system'

export const THEME_STORAGE_KEY = 'cvmatch_theme'

export function getStoredTheme(): ThemeMode {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return 'system'
  }
  const val = localStorage.getItem(THEME_STORAGE_KEY)
  if (val === 'light' || val === 'dark' || val === 'system') {
    return val
  }
  return 'system'
}

export function setStoredTheme(theme: ThemeMode): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Ignore storage errors in restricted iframe/browser modes
  }
}

export function getSystemTheme(): 'light' | 'dark' {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark'
  }
  return 'light'
}

export function resolveTheme(theme: ThemeMode): 'light' | 'dark' {
  if (theme === 'system') {
    return getSystemTheme()
  }
  return theme
}

export function applyTheme(theme: ThemeMode): 'light' | 'dark' {
  const resolved = resolveTheme(theme)
  if (typeof document !== 'undefined') {
    if (resolved === 'dark') {
      document.documentElement.classList.add('dark')
    } else {
      document.documentElement.classList.remove('dark')
    }
    document.documentElement.setAttribute('data-theme', resolved)
    const metaTheme = document.querySelector('meta[name="theme-color"]')
    if (metaTheme) {
      metaTheme.setAttribute('content', resolved === 'dark' ? '#0B0F14' : '#FFFFFF')
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cvmatch-theme-change', { detail: theme }))
  }
  return resolved
}
