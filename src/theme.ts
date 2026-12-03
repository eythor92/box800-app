/** Ljóst eða dökkt útlit. Valið geymist í þessu tæki (vafra). Sjálfgefið: dökkt. */
export type ThemePref = 'dark' | 'light' | 'system'

const KEY = 'box800-theme'
let forcedDark = false

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'system') return v
  } catch { /* geymsla ekki í boði */ }
  return 'dark'
}

function resolved(): 'dark' | 'light' {
  if (forcedDark) return 'dark'
  const p = getThemePref()
  if (p === 'system') return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  return p
}

export function applyTheme() {
  const t = resolved()
  document.documentElement.dataset.theme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#ffffff' : '#090b0d')
}

export function setThemePref(p: ThemePref) {
  try { if (p === 'dark') localStorage.removeItem(KEY); else localStorage.setItem(KEY, p) } catch { /* ekkert */ }
  applyTheme()
}

/** Stöðvarskjárinn er alltaf dökkur */
export function forceDark(on: boolean) { forcedDark = on; applyTheme() }

export function installTheme() {
  applyTheme()
  window.matchMedia?.('(prefers-color-scheme: light)').addEventListener?.('change', applyTheme)
}
