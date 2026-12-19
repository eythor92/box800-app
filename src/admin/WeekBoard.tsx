import { Children, useEffect, useRef, useState } from 'react'

const KEY = 'box800-wk-widths'
const MIN = 220

/**
 * Dagarnir í vikuritlinum hlið við hlið. Draga má hægri brún hvers dags til að breikka hann
 * (tvísmellt á brúnina = aftur sjálfgefin breidd). Breiddin er munuð í þessum vafra.
 */
export default function WeekBoard({ children }: { children: React.ReactNode }) {
  const kids = Children.toArray(children)
  const [w, setW] = useState<Record<number, number>>(() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } })
  const cols = useRef<(HTMLDivElement | null)[]>([])
  const drag = useRef<{ i: number; x: number; start: number } | null>(null)
  const [active, setActive] = useState<number | null>(null)
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(w)) } catch { /* ekkert */ } }, [w])

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current; if (!d) return
      setW((o) => ({ ...o, [d.i]: Math.max(MIN, Math.round(d.start + e.clientX - d.x)) }))
    }
    const up = () => { drag.current = null; setActive(null); document.body.style.cursor = ''; document.body.style.userSelect = '' }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
  }, [])

  const tpl = kids.map((_, i) => (w[i] ? `${w[i]}px` : `minmax(250px, 1fr)`)).join(' ')
  return (
    <div className="wk-board" style={{ gridTemplateColumns: tpl }}>
      {kids.map((k, i) => (
        <div key={i} ref={(el) => { cols.current[i] = el }} className="wk-cell">
          {k}
          <div className={'wk-grip' + (active === i ? ' on' : '')} role="separator" aria-orientation="vertical" aria-label="Draga til að breikka dálkinn" title="Dragðu til að breikka · tvísmelltu til að jafna"
            onPointerDown={(e) => {
              e.preventDefault()
              drag.current = { i, x: e.clientX, start: cols.current[i]?.offsetWidth ?? 300 }
              setActive(i); document.body.style.cursor = 'col-resize'; document.body.style.userSelect = 'none'
            }}
            onDoubleClick={() => setW((o) => { const n = { ...o }; delete n[i]; return n })} />
        </div>
      ))}
    </div>
  )
}
