import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Program, Workout } from '../api'
import { Icon } from '../components/Icon'
import { WorkoutRender } from '../pages/WorkoutView'
import { addDays, cap1, dayLabel, today } from '../util'

const HIDE_KEY = 'box800-cal-hidden'
const DAYS = ['MÁN', 'ÞRI', 'MIÐ', 'FIM', 'FÖS', 'LAU', 'SUN']

/** Fyrsti titill sem segir eitthvað um æfinguna (ekki fyrirsögn) */
function headline(w: Workout): string {
  const c = w.components.find((x) => x.type !== 'header' && x.title?.trim()) ?? w.components.find((x) => x.title?.trim())
  return c?.title?.trim() || 'Æfing'
}

type Open = { w: Workout; rect: DOMRect } | { add: string; rect: DOMRect }

/**
 * Vikuyfirlit yfir allar æfingar, einn dálkur á dag.
 * Smellt á æfingu → gluggi með æfingunni; blýantur → ritillinn.
 */
export default function WorkoutCalendar({ week, programs, workouts, onEdit }: {
  week: string; programs: Program[]; workouts: Workout[]; onEdit: (prog: number, day: string) => void
}) {
  const [hidden, setHidden] = useState<Set<number>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(HIDE_KEY) || '[]')) } catch { return new Set() }
  })
  const [filter, setFilter] = useState(false)
  const [open, setOpen] = useState<Open | null>(null)
  useEffect(() => { try { localStorage.setItem(HIDE_KEY, JSON.stringify([...hidden])) } catch { /* ekkert */ } }, [hidden])
  useEffect(() => { setOpen(null) }, [week])

  const order = new Map(programs.map((p, i) => [p.id, i]))
  const byId = new Map(programs.map((p) => [p.id, p]))
  const shown = programs.filter((p) => !hidden.has(p.id))
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i))
  const t = today()

  return (
    <div style={{ marginTop: 20 }}>
      <div className="row" style={{ gap: 10, flexWrap: 'wrap', position: 'relative' }}>
        <button className="btn btn-ghost btn-sm" onClick={() => setFilter((f) => !f)} aria-expanded={filter}>
          <span className="wc-count">{shown.length}</span>
          {shown.length === programs.length ? 'Öll námskeið' : shown.map((p) => p.name).join(', ') || 'Ekkert valið'}
          <Icon name={filter ? 'up' : 'down'} size={16} />
        </button>
        {filter && (
          <>
            <button className="wc-scrim" aria-label="Loka" onClick={() => setFilter(false)} />
            <div className="wc-filter" role="group" aria-label="Námskeið sem sjást">
              {programs.map((p) => (
                <label key={p.id} className="row" style={{ gap: 10, minHeight: 38, cursor: 'pointer' }}>
                  <input type="checkbox" checked={!hidden.has(p.id)} onChange={(e) => setHidden((h) => { const n = new Set(h); if (e.target.checked) n.delete(p.id); else n.add(p.id); return n })} />
                  <span className="dot" style={{ background: p.color }} />{p.name}
                </label>
              ))}
              <div className="row" style={{ gap: 8, marginTop: 8 }}>
                <button className="btn btn-ghost btn-sm" onClick={() => setHidden(new Set())}>Öll</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setHidden(new Set(programs.map((p) => p.id)))}>Ekkert</button>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="wc-grid">
        {days.map((d, i) => {
          const list = workouts.filter((w) => w.day === d && !hidden.has(w.program_id) && byId.has(w.program_id))
            .sort((a, b) => (order.get(a.program_id) ?? 0) - (order.get(b.program_id) ?? 0))
          const missing = shown.filter((p) => !list.some((w) => w.program_id === p.id))
          return (
            <div key={d} className={'wc-col' + (d === t ? ' today' : '')}>
              <div className="wc-head"><span>{DAYS[i]}</span><b>{+d.slice(8)}</b></div>
              <div className="wc-list">
                {list.map((w) => {
                  const p = byId.get(w.program_id)!
                  return (
                    <button key={w.program_id} className={'wc-card' + (open && 'w' in open && open.w === w ? ' on' : '')} style={{ borderLeftColor: p.color }}
                      onClick={(e) => setOpen({ w, rect: e.currentTarget.getBoundingClientRect() })}>
                      <span className="wc-prog">{p.name}</span>
                      <span className="wc-title">{headline(w)}</span>
                      {w.status !== 'published' && <span className="wc-draft">DRÖG</span>}
                    </button>
                  )
                })}
                {missing.length > 0 && (
                  <button className="wc-add" onClick={(e) => setOpen({ add: d, rect: e.currentTarget.getBoundingClientRect() })}>
                    <Icon name="plus" size={16} />Æfing
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {open && (
        <Pop rect={open.rect} onClose={() => setOpen(null)}>
          {'w' in open ? (
            <>
              <div className="wc-pop-head">
                <span className="dot" style={{ background: byId.get(open.w.program_id)?.color }} />
                <div className="grow">
                  <div style={{ fontWeight: 800 }}>{byId.get(open.w.program_id)?.name}</div>
                  <div className="muted" style={{ fontSize: 13 }}>{cap1(dayLabel(open.w.day, true))}{open.w.status !== 'published' ? ' · drög' : ''}</div>
                </div>
                <button className="icon-btn" aria-label="Breyta æfingu" title="Breyta" onClick={() => onEdit(open.w.program_id, open.w.day)}><Icon name="edit" size={20} /></button>
                <button className="icon-btn" aria-label="Loka" onClick={() => setOpen(null)}><Icon name="x" size={20} /></button>
              </div>
              <div className="wc-pop-body"><WorkoutRender w={open.w} /></div>
            </>
          ) : (
            <>
              <div className="wc-pop-head">
                <div className="grow" style={{ fontWeight: 800 }}>Ný æfing · {dayLabel(open.add)}</div>
                <button className="icon-btn" aria-label="Loka" onClick={() => setOpen(null)}><Icon name="x" size={20} /></button>
              </div>
              <div className="wc-pop-body" style={{ display: 'grid', gap: 6 }}>
                {shown.filter((p) => !workouts.some((w) => w.day === open.add && w.program_id === p.id)).map((p) => (
                  <button key={p.id} className="wc-pick" onClick={() => onEdit(p.id, open.add)}>
                    <span className="dot" style={{ background: p.color }} />{p.name}<Icon name="next" size={16} style={{ marginLeft: 'auto' }} />
                  </button>
                ))}
              </div>
            </>
          )}
        </Pop>
      )}
    </div>
  )
}

/** Gluggi við hliðina á spjaldinu í tölvu; neðst á skjánum í síma */
function Pop({ rect, onClose, children }: { rect: DOMRect; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<React.CSSProperties>({ visibility: 'hidden' })
  const narrow = typeof window !== 'undefined' && window.innerWidth < 700

  useLayoutEffect(() => {
    if (narrow || !ref.current) { setPos({}); return }
    const W = 380, gap = 10, vw = window.innerWidth, vh = window.innerHeight
    const h = Math.min(ref.current.offsetHeight, vh - 32)
    const left = rect.right + gap + W <= vw - 12 ? rect.right + gap : Math.max(12, rect.left - gap - W)
    const top = Math.min(Math.max(16, rect.top - 10), vh - h - 16)
    setPos({ left, top, width: W })
  }, [rect, narrow])

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    const s = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    window.addEventListener('scroll', s, true)
    return () => { window.removeEventListener('keydown', k); window.removeEventListener('scroll', s, true) }
  }, [onClose])

  if (narrow) return (
    <>
      <button className="sheet-back" aria-label="Loka" onClick={onClose} />
      <div ref={ref} className="sheet" role="dialog"><div className="grip" />{children}</div>
    </>
  )
  return (
    <>
      <button className="wc-scrim" aria-label="Loka" onClick={onClose} />
      <div ref={ref} className="wc-pop" role="dialog" style={pos}>{children}</div>
    </>
  )
}
