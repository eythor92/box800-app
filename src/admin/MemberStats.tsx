import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../ctx'
import { Avatar, Icon } from '../components/Icon'
import { dayKey, DAYS_SHORT, relDay, shortTime, today, weekdayIdx } from '../util'

/** Mæting hvers iðkanda á tímabili: fjöldi, uppáhaldstími og síðasta mæting */
export default function MemberStats({ from, to }: { from: string; to: string }) {
  const nav = useNavigate()
  const { data: log } = useData((a) => a.visitLog(from, to), [from, to])
  const { data: members } = useData((a) => a.members())
  const { data: programs } = useData((a) => a.programs(), [], 'programs')
  const [least, setLeast] = useState(false)
  const [all, setAll] = useState(false)
  const [q, setQ] = useState('')

  const rows = useMemo(() => {
    if (!log || !members) return null
    const by = new Map<string, { n: number; last: string; times: Map<string, number> }>()
    for (const v of log) {
      const m = by.get(v.profile_id) ?? { n: 0, last: '', times: new Map<string, number>() }
      const at = new Date(v.starts_at).toISOString(), name = programs?.find((p) => p.id === v.program_id)?.name ?? ''
      const t = `${DAYS_SHORT[weekdayIdx(dayKey(new Date(at)))]} ${shortTime(at)} ${name}`.trim()
      m.n++; if (at > m.last) m.last = at
      m.times.set(t, (m.times.get(t) ?? 0) + 1); by.set(v.profile_id, m)
    }
    const t = today()
    return members
      // allir sem mættu, og líka þau sem eru með virka áskrift en mættu aldrei
      .filter((m) => by.has(m.id) || (m.role === 'member' && m.membership_status === 'active' && (!m.ends_on || m.ends_on.slice(0, 10) >= t)))
      .map((m) => { const v = by.get(m.id); const fav = v && [...v.times].sort((a, b) => b[1] - a[1])[0]; return { id: m.id, name: m.full_name || m.email || '?', avatar: m.avatar_url, n: v?.n ?? 0, last: v?.last ?? '', fav: fav && fav[1] > 1 ? fav : null } })
      .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'is'))
  }, [log, members, programs])

  const sorted = rows && (least ? [...rows].sort((a, b) => a.n - b.n || a.name.localeCompare(b.name, 'is')) : rows)
  const found = sorted?.filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()))
  const none = rows?.filter((r) => !r.n).length ?? 0

  return (
    <section className="a-card">
      <div className="row" style={{ justifyContent: 'space-between', gap: 10 }}>
        <h2 className="mp-h" style={{ margin: 0 }}>Mæting iðkenda</h2>
        <button className="link" style={{ fontSize: 14 }} onClick={() => setLeast(!least)}>{least ? 'Oftast fyrst' : 'Sjaldnast fyrst'}</button>
      </div>
      {!found || !rows ? <div className="spinner" /> : (
        <>
          <div className="muted" style={{ fontSize: 14 }}>{rows.length - none} mættu á tímabilinu{none ? `, ${none} með virka áskrift mættu aldrei` : ''}.</div>
          <div className="row a-search" style={{ background: 'var(--soft-2)' }}>
            <Icon name="search" size={20} color="var(--muted)" />
            <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Leita að nafni…" aria-label="Leita að iðkanda" />
            {q && <button className="icon-btn" aria-label="Hreinsa leit" onClick={() => setQ('')}><Icon name="x" size={18} /></button>}
          </div>
          {found.length === 0 && <div className="muted" style={{ marginTop: 14 }}>Enginn fannst.</div>}
          {found.slice(0, all || q ? undefined : 15).map((r) => (
            <button key={r.id} className="ins-row" onClick={() => nav(`/stjorn/idkendur/${r.id}?t=attendance`)}>
              <Avatar src={r.avatar} name={r.name} size={36} />
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="ellipsis" style={{ display: 'block' }}>{r.name}</span>
                <small className="muted ellipsis" style={{ display: 'block', fontSize: 13 }}>{r.fav ? `Oftast ${r.fav[0]} (${r.fav[1]}x)` : r.last ? `Síðast ${relDay(r.last).toLowerCase()}` : 'Mætti ekki'}</small>
              </span>
              <b>{r.n}</b>
            </button>
          ))}
          {!q && found.length > 15 && <button className="btn btn-ghost btn-sm" style={{ marginTop: 14 }} onClick={() => setAll(!all)}>{all ? 'Sýna færri' : `Sýna alla (${found.length})`}</button>}
        </>
      )}
    </section>
  )
}
