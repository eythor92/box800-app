import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'

type Opt = { id: number | null; name: string; color?: string | null }

/** Fellilisti fyrir námskeið, með örvum fyrir fyrri og næstu viku.
    Í síma opnast listi símans sjálfs; með mús opnast okkar eigin listi. */
export default function ProgPicker({ value, options, all, onChange, onWeek }: {
  value: number | null; options: { id: number; name: string; color?: string | null }[]; all?: string
  onChange: (id: number | null) => void; onWeek: (dir: -1 | 1) => void
}) {
  const cur = options.find((o) => o.id === value)
  const [mouse] = useState(() => window.matchMedia('(hover: hover) and (pointer: fine)').matches)
  const label = (
    <>
      {cur?.color && <span className="dot" style={{ background: cur.color }} />}
      <span className="ellipsis">{cur?.name ?? all ?? 'Námskeið'}</span>
      <Icon name="down" size={18} />
    </>
  )
  return (
    <div className="pp">
      <button className="icon-btn" aria-label="Fyrri vika" onClick={() => onWeek(-1)}><Icon name="back" /></button>
      {mouse ? <Menu label={label} value={value} items={[...(all ? [{ id: null, name: all }] : []), ...options]} onChange={onChange} /> : (
        <div className="pp-pill">
          {label}
          <select aria-label="Námskeið" value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
            {all && <option value="">{all}</option>}
            {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </div>
      )}
      <button className="icon-btn" aria-label="Næsta vika" onClick={() => onWeek(1)}><Icon name="next" /></button>
    </div>
  )
}

function Menu({ label, value, items, onChange }: { label: React.ReactNode; value: number | null; items: Opt[]; onChange: (id: number | null) => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    box.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', out)
    return () => document.removeEventListener('pointerdown', out)
  }, [open])
  const close = () => { setOpen(false); btn.current?.focus() }
  const onKey = (e: React.KeyboardEvent) => {
    if (!open) { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true) } return }
    if (e.key === 'Escape') { e.preventDefault(); close() }
    if (e.key === 'Tab') setOpen(false)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const all = [...(box.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])]
      const i = all.indexOf(document.activeElement as HTMLElement)
      all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus()
    }
  }
  return (
    <div className="pp-wrap" ref={box} onKeyDown={onKey}>
      <button ref={btn} className={'pp-pill' + (open ? ' open' : '')} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
      {open && (
        <div className="pp-menu" role="listbox" aria-label="Námskeið">
          {items.map((o) => (
            <button key={o.id ?? 'all'} role="option" aria-selected={o.id === value} onClick={() => { onChange(o.id); close() }}>
              <span className="dot" style={{ background: o.color ?? 'transparent' }} />
              <span className="ellipsis">{o.name}</span>
              {o.id === value && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
