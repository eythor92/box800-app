/** Ýtt á prófílmynd (<img data-zoom="nafn">): hún stækkar á miðjum skjánum. Ýtt hvar sem er til að loka. */
export function installAvatarZoom() {
  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement
    if (!(t instanceof HTMLImageElement) || !t.dataset.zoom) return
    // Myndin er oft inni í hnappi (t.d. tíma í tímatöflunni) sem á ekki að opnast um leið
    e.preventDefault(); e.stopPropagation()
    open(t, t.dataset.zoom)
  }, true)
}

function open(from: HTMLImageElement, name: string) {
  const back = document.createElement('button')
  back.type = 'button'; back.className = 'av-zoom'; back.setAttribute('role', 'dialog'); back.setAttribute('aria-label', `Mynd af ${name}. Ýttu til að loka`)
  const img = document.createElement('img'); img.src = from.src; img.alt = ''
  const cap = document.createElement('span'); cap.textContent = name
  back.append(img, cap); document.body.append(back)

  // Vex út frá litlu myndinni og fer aftur á sinn stað
  const a = from.getBoundingClientRect(), b = img.getBoundingClientRect()
  const small = `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})`
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const run = (dir: PlaybackDirection) => {
    const o = { duration: calm ? 0 : 260, easing: 'cubic-bezier(.2,.8,.2,1)', direction: dir, fill: 'both' as const }
    back.animate([{ backgroundColor: 'rgba(0,0,0,0)' }, { backgroundColor: 'rgba(0,0,0,.82)' }], o)
    cap.animate([{ opacity: 0 }, { opacity: 1 }], o)
    return img.animate([{ transform: small }, { transform: 'none' }], o)
  }
  run('normal'); back.focus({ preventScroll: true })
  let closing = false
  const close = () => {
    if (closing) return
    closing = true; document.removeEventListener('keydown', key, true); window.removeEventListener('hashchange', close)
    run('reverse').finished.finally(() => back.remove())
  }
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
  back.addEventListener('click', close); document.addEventListener('keydown', key, true); window.addEventListener('hashchange', close)
}
