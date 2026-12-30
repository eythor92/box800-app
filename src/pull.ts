/**
 * Draga niður efst á síðu til að sækja allt nýjasta (og nýja útgáfu af appinu ef hún er til).
 * Sendir atburðinn „box800-pull“; App.tsx sækir gögnin og update.ts athugar útgáfuna.
 */
const NEED = 72 // hversu langt þarf að draga

export function installPull() {
  const el = document.createElement('div')
  el.className = 'ptr'; el.setAttribute('aria-hidden', 'true')
  el.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5" stroke-linejoin="round"/></svg>'
  document.body.appendChild(el)

  let on = false, active = false, busy = false, x0 = 0, y0 = 0, pull = 0
  const show = (y: number, spin = false) => {
    el.classList.toggle('spin', spin)
    el.style.transform = `translate(-50%, ${y}px)`
    el.style.opacity = String(Math.min(1, y / 40))
    const svg = el.firstElementChild as SVGElement
    svg.style.transform = spin ? '' : `rotate(${y * 3.2}deg)`
  }
  const hide = () => { el.classList.add('back'); show(0); setTimeout(() => el.classList.remove('back'), 260) }

  // Er eitthvað undir fingrinum sem er sjálft skrollað niður?
  const scrolledInside = (n: HTMLElement | null) => { for (; n && n !== document.body; n = n.parentElement) if (n.scrollTop > 0) return true; return false }

  document.addEventListener('touchstart', (e) => {
    const t = e.target as HTMLElement
    on = !busy && e.touches.length === 1 && window.scrollY <= 0
      && !document.querySelector('.sheet, .modal, .drawer, .a-side.open, .wc-pop, .kp, .auth')
      && !t.closest('input, textarea, select, [data-nodrag]') && !scrolledInside(t)
    active = false; pull = 0; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY
  }, { passive: true })

  document.addEventListener('touchmove', (e) => {
    if (!on) return
    const dy = e.touches[0].clientY - y0, dx = Math.abs(e.touches[0].clientX - x0)
    if (!active) {
      if (dy < -4 || dx > 12) { on = false; return }
      if (dy < 10 || window.scrollY > 0) return
      active = true
    }
    pull = Math.min(110, Math.max(0, dy - 10) * 0.55)
    show(pull)
    if (e.cancelable) e.preventDefault()
  }, { passive: false })

  const end = () => {
    if (!on) return
    on = false
    if (!active) return
    if (pull < NEED) { hide(); return }
    busy = true
    el.classList.add('back'); show(56, true)
    window.dispatchEvent(new Event('box800-pull'))
    setTimeout(() => { busy = false; hide() }, 900)
  }
  document.addEventListener('touchend', end)
  document.addEventListener('touchcancel', () => { if (active) hide(); on = false; active = false })
}
