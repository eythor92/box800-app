import { Link } from 'react-router-dom'
import type { ClassRow } from '../api'
import { addDays, dayKey, hhmm, today } from '../util'

const DAYS = ['Mán', 'Þri', 'Mið', 'Fim', 'Fös', 'Lau', 'Sun']
const PX = 54 // hæð á hverja klukkustund

const mins = (iso: string) => { const d = new Date(iso); return d.getUTCHours() * 60 + d.getUTCMinutes() } // Ísland = UTC

/** Raða tímum sem skarast hlið við hlið */
function lanes(list: ClassRow[]) {
  const sorted = [...list].sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at))
  const out: { c: ClassRow; lane: number; of: number }[] = []
  let group: { c: ClassRow; lane: number }[] = [], groupEnd = -1
  const flush = () => { const n = Math.max(1, ...group.map((g) => g.lane + 1)); group.forEach((g) => out.push({ ...g, of: n })); group = [] }
  for (const c of sorted) {
    const s = mins(c.starts_at), e = Math.max(s + 20, mins(c.ends_at))
    if (s >= groupEnd) { flush(); groupEnd = -1 }
    const used = new Set(group.filter((g) => mins(g.c.ends_at) > s).map((g) => g.lane))
    let lane = 0; while (used.has(lane)) lane++
    group.push({ c, lane }); groupEnd = Math.max(groupEnd, e)
  }
  flush()
  return out
}

/** Vikudagatal yfir tíma með tímaás (eins og dagatal) */
export default function ClassCalendar({ week, classes, showCancelled, onDay }: {
  week: string; classes: ClassRow[]; showCancelled: boolean; onDay: (d: string) => void
}) {
  const vis = classes.filter((c) => showCancelled || !c.cancelled)
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i))
  const from = Math.min(6, ...vis.map((c) => Math.floor(mins(c.starts_at) / 60)))
  const to = Math.max(20, ...vis.map((c) => Math.ceil(mins(c.ends_at) / 60)))
  const hours = Array.from({ length: to - from }, (_, i) => from + i)
  const t = today()

  return (
    <div className="cc">
      <div className="cc-inner">
        <div className="cc-head">
          <div />
          {days.map((d, i) => (
            <button key={d} className={'cc-day' + (d === t ? ' today' : '')} onClick={() => onDay(d)} title="Sjá daginn">
              {DAYS[i]} <b>{+d.slice(8)}</b>
            </button>
          ))}
        </div>
        <div className="cc-body" style={{ height: hours.length * PX }}>
          <div className="cc-hours">
            {hours.map((h) => <div key={h} style={{ height: PX }}>{String(h).padStart(2, '0')}:00</div>)}
          </div>
          {days.map((d) => (
            <div key={d} className={'cc-col' + (d === t ? ' today' : '')} style={{ backgroundSize: `100% ${PX}px` }}>
              {lanes(vis.filter((c) => dayKey(new Date(c.starts_at)) === d)).map(({ c, lane, of }) => {
                const s = mins(c.starts_at), e = Math.max(s + 30, mins(c.ends_at))
                const full = c.booked >= c.cap
                return (
                  <Link key={c.id} to={`/thjalfari/timi/${c.id}`} className={'cc-ev' + (c.cancelled ? ' off' : '')}
                    style={{ top: ((s - from * 60) / 60) * PX + 1, height: ((e - s) / 60) * PX - 3, left: `calc(${(lane / of) * 100}% + 2px)`, width: `calc(${100 / of}% - 4px)`, ['--c' as string]: c.color }}
                    title={`${c.program} ${hhmm(c.starts_at)}–${hhmm(c.ends_at)} · ${c.coach_name ?? 'Enginn þjálfari'} · ${c.booked}/${c.cap}${c.waiting ? ` · ${c.waiting} á biðlista` : ''}`}>
                    <div className="cc-ev-top">
                      <span className="cc-ev-name">{c.program}: {hhmm(c.starts_at)}</span>
                      <span className={'cc-ev-n' + (full ? ' full' : '')}>{c.booked}{c.waiting ? '+' : ''}<i>{c.cap}</i></span>
                    </div>
                    <div className="cc-ev-coach">{c.cancelled ? 'AFLÝST' : c.coach_name ?? '–'}</div>
                  </Link>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
