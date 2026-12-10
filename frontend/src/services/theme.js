const THEME_STORAGE_KEY = 'edushare.theme'

export function getInitialTheme() {
  if (typeof window === 'undefined') return 'light'
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    // Ignore storage access failures.
  }
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark'
  }
  return 'light'
}

export function applyTheme(theme) {
  if (typeof document === 'undefined') return theme
  const normalized = theme === 'dark' ? 'dark' : 'light'
  document.documentElement.setAttribute('data-theme', normalized)
  const metaTheme = document.querySelector('meta[name="theme-color"]')
  if (metaTheme) {
    metaTheme.setAttribute('content', normalized === 'dark' ? '#000000' : '#ffffff')
  }
  return normalized
}

export function setTheme(theme) {
  const normalized = applyTheme(theme)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, normalized)
    } catch {
      // Ignore storage access failures.
    }
  }
  return normalized
}

export function initTheme() {
  return applyTheme(getInitialTheme())
}
