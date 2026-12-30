import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp, useData } from '../ctx'
import { Icon } from '../components/Icon'
import { DayBar } from '../pages/Schedule'
import ClassCalendar from './ClassCalendar'
import { addDays, mondayOf, cap1, dayKey, dayLabel, dayStart, errMsg, hhmm, today, weekdayIdx, DAYS_SHORT } from '../util'

export default function AdminClasses() {
  const { api, toast, refresh } = useApp()
  const [day, setDay] = useState(today())
  const [view, setView] = useState<'week' | 'day'>(() => { try { return sessionStorage.getItem('box800-cls-view') === 'day' || (!sessionStorage.getItem('box800-cls-view') && window.innerWidth < 700) ? 'day' : 'week' } catch { return 'week' } })
  const [showCancelled, setShowCancelled] = useState(false)
  useEffect(() => { try { sessionStorage.setItem('box800-cls-view', view) } catch { /* ekkert */ } }, [view])
  const week = mondayOf(day)
  const { data: weekData } = useData((a) => view === 'week' ? a.classList(dayStart(week), dayStart(addDays(week, 7))) : Promise.resolve(null), [week, view])
  const [scope, setScope] = useState<Record<number, 'one' | 'all'>>({})
  const { data, error } = useData((a) => a.classList(dayStart(day), dayStart(addDays(day, 1))), [day])
  const { data: programs } = useData((a) => a.programs(), [], 'programs')
  const { data: staff } = useData((a) => a.staff())
  const [nc, setNc] = useState<null | { program_id: number; day: string; time: string; mins: number; cap: string; coach_id: string; title: string }>(null)
  const [ec, setEc] = useState<null | { id: number; title: string; base: string; coach_id: string; cap: number; oldCap: number; oldCoach: string; oldTitle: string }>(null)
  async function addClass() {
    if (!nc) return
    if (!/^\d{1,2}:\d{2}$/.test(nc.time)) { toast('Klukkan á að vera t.d. 12:00'); return }
    const [h, m] = nc.time.split(':').map(Number)
    // Ísland er alltaf á UTC
    const start = new Date(`${nc.day}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`)
    if (+start < Date.now()) { toast('Tíminn er liðinn'); return }
    try {
      await api.addClass({ program_id: nc.program_id, starts_at: start.toISOString(), ends_at: new Date(+start + nc.mins * 60000).toISOString(), cap: nc.cap ? Number(nc.cap) : null, coach_id: nc.coach_id || null, title: nc.title.trim() || null })
      toast(`Tíma bætt við: ${nc.title.trim() || programs?.find((p) => p.id === nc.program_id)?.name} ${cap1(dayLabel(nc.day))} kl. ${nc.time}`)
      setDay(nc.day); setNc(null); refresh()
    } catch (e) { toast(errMsg(e)) }
  }
  const list = useMemo(() => (data ?? []).filter((c) => dayKey(new Date(c.starts_at)) === day), [data, day])

  async function setCap(id: number, cap: number, sc: 'one' | 'all') {
    if (cap < 1) return
    try { const n = await api.setCap(id, cap, sc); toast(`Hámark ${cap}${n ? ` – ${n} ${n === 1 ? 'fór' : 'fóru'} sjálfkrafa inn af biðlista` : ''}`); refresh() } catch (e) { toast(errMsg(e)) }
  }

  const cols = '80px minmax(0,1.4fr) minmax(0,1fr) 100px 160px 90px minmax(0,1.3fr) 110px'
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1>Tímar</h1>
          <div className="muted" style={{ fontSize: 14 }}>Breyttu hámarksfjölda hvenær sem er, fyrir hvern tíma. Ef plássum fjölgar fer fólk sjálfkrafa inn af biðlista.</div>
        </div>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <button className="btn btn-primary" onClick={() => programs?.length && setNc({ program_id: programs[0].id, day, time: '12:00', mins: 60, cap: '', coach_id: '', title: '' })}>+ Bæta við tíma</button>
        <div className="row a-seg">
          {([['day', 'Dagur'], ['week', 'Vika']] as const).map(([v, l]) => <button key={v} className={`chip${view === v ? ' on' : ''}`} style={{ minHeight: 36 }} onClick={() => setView(v)}>{l}</button>)}
        </div>
        <button className="btn btn-ghost btn-sm" style={{ height: 46 }} onClick={() => setDay(today())}>Í dag</button>
        <div className="row a-seg a-nav-d">
          <button className="icon-btn" aria-label="Fyrr" onClick={() => setDay(addDays(day, view === 'week' ? -7 : -1))}><Icon name="back" /></button>
          <div style={{ minWidth: 210, textAlign: 'center', fontWeight: 700 }}>{view === 'week' ? `${dayLabel(week)} – ${dayLabel(addDays(week, 6))}` : cap1(dayLabel(day, true))}</div>
          <button className="icon-btn" aria-label="Seinna" onClick={() => setDay(addDays(day, view === 'week' ? 7 : 1))}><Icon name="next" /></button>
        </div>
        </div>
      </div>
      {error && <div className="error" style={{ marginTop: 16 }}>{error}</div>}

      {view === 'week' && (
        <>
          <label className="row" style={{ gap: 8, marginTop: 16, justifyContent: 'flex-end', fontSize: 13, fontWeight: 700, color: 'var(--muted)', cursor: 'pointer' }}>
            <input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} />Sýna aflýsta tíma
          </label>
          {!weekData ? <div className="spinner" /> : <ClassCalendar week={week} classes={weekData} showCancelled={showCancelled} onDay={(d) => { setDay(d); setView('day') }} />}
          <div className="muted" style={{ fontSize: 13, marginTop: 8 }}>Ýttu á tíma til að sjá hverjir eru skráðir. Ýttu á dag til að breyta fjölda og þjálfara.</div>
        </>
      )}

      {view === 'day' && <>
      <div className="only-m" style={{ marginTop: 14 }}><DayBar week={week} day={day} setDay={setDay} /></div>
      <div className="a-table t-cls" style={{ marginTop: 22 }}>
        <div className="a-wide" style={{ minWidth: 980 }}>
          <div className="thead" style={{ gridTemplateColumns: cols }}>
            <div>Tími</div><div>Námskeið</div><div>Þjálfari</div><div>Skráðir</div><div>Hámark</div><div>Biðlisti</div><div>Breyting gildir fyrir</div><div></div>
          </div>
          {!data && !error && <div className="spinner" />}
          {data && list.length === 0 && <div className="tr muted">Engir tímar þennan dag.</div>}
          {list.map((c) => {
            const sc = scope[c.id] ?? 'one'
            return (
              <div key={c.id} className="tr" style={{ gridTemplateColumns: cols }}>
                <div style={{ fontWeight: 700, fontSize: 16 }}>{hhmm(c.starts_at)}</div>
                <div className="row" style={{ gap: 6, minWidth: 0 }}>
                  <Link to={`/thjalfari/timi/${c.id}`} className="row ellipsis" style={{ fontWeight: 700, textDecoration: 'none', gap: 8, minWidth: 0 }}><span className="dot" style={{ background: c.color }} />{c.program}{c.cancelled && <span className="badge badge-danger">Aflýst</span>}</Link>
                  <button className="icon-btn" style={{ width: 32, height: 32, flexShrink: 0 }} aria-label={'Breyta ' + c.program} onClick={() => { const base = programs?.find((p) => p.id === c.program_id)?.name ?? ''; const t = c.program === base ? '' : c.program; setEc({ id: c.id, title: t, base, coach_id: c.coach_id ?? '', cap: c.cap, oldCap: c.cap, oldCoach: c.coach_id ?? '', oldTitle: t }) }}><Icon name="edit" size={16} /></button>
                </div>
                <div style={{ color: 'var(--text-3)' }}>{c.coach_name ?? '–'}</div>
                <div style={{ fontWeight: 700, color: c.booked > c.cap ? 'var(--warn)' : undefined }}>{c.booked} / {c.cap}</div>
                <div className="stepper">
                  <button aria-label="Fækka plássum" onClick={() => setCap(c.id, c.cap - 1, sc)}>−</button>
                  <span>{c.cap}</span>
                  <button aria-label="Fjölga plássum" onClick={() => setCap(c.id, c.cap + 1, sc)}>+</button>
                </div>
                <div style={{ fontWeight: 700, color: c.waiting ? 'var(--warn)' : 'var(--muted)' }}>{c.waiting ? `${c.waiting} bíða` : '–'}</div>
                <select className="select" style={{ height: 40, fontSize: 14 }} value={sc} aria-label="Breyting gildir fyrir" onChange={(e) => setScope({ ...scope, [c.id]: e.target.value as 'one' | 'all' })}>
                  <option value="one">Bara þennan tíma</option>
                  <option value="all">Alla {DAYS_SHORT[weekdayIdx(day)].toLowerCase()}. kl. {hhmm(c.starts_at)}</option>
                </select>
                <button className="btn btn-sm btn-danger" onClick={async () => { if (!c.cancelled && !window.confirm(`Aflýsa ${c.program} kl. ${hhmm(c.starts_at)}? ${c.booked} skráðir fá tilkynningu.`)) return; try { await api.cancelClass(c.id, !c.cancelled); toast(c.cancelled ? 'Tíminn er aftur virkur' : 'Tíma aflýst – skráðir fá tilkynningu'); refresh() } catch (e) { toast(errMsg(e)) } }}>{c.cancelled ? 'Endurvekja' : 'Aflýsa'}</button>
              </div>
            )
          })}
        </div>
      </div>
      {list.some((c) => c.booked > c.cap) && <div className="muted" style={{ marginTop: 8, fontSize: 13, color: 'var(--warn)' }}>Fleiri skráðir en hámark í sumum tímum. Enginn er afskráður sjálfkrafa, en enginn nýr kemst inn fyrr en losnar.</div>}

      </>}

      <section className="a-card" style={{ marginTop: 26 }}>
        <h2 className="display" style={{ margin: 0, fontSize: 24 }}>Sjálfgefinn hámarksfjöldi</h2>
        <div className="muted" style={{ fontSize: 14 }}>Gildir fyrir alla tíma námskeiðsins nema þá sem þú hefur breytt sérstaklega.</div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 12, marginTop: 14 }}>
          {(programs ?? []).map((p) => (
            <div key={p.id} className="row" style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 'var(--r)', padding: '8px 10px' }}>
              <span className="dot" style={{ background: p.color }} /><span style={{ fontWeight: 600, minWidth: 120 }}>{p.name}</span>
              <div className="stepper">
                <button aria-label={`Fækka í ${p.name}`} onClick={async () => { if (p.default_cap > 1) { await api.updateProgramCap(p.id, p.default_cap - 1); refresh() } }}>−</button>
                <span>{p.default_cap}</span>
                <button aria-label={`Fjölga í ${p.name}`} onClick={async () => { await api.updateProgramCap(p.id, p.default_cap + 1); refresh() }}>+</button>
              </div>
            </div>
          ))}
        </div>
      </section>
      {nc && (
        <>
          <button className="modal-back" aria-label="Loka" onClick={() => setNc(null)} />
          <form className="modal" role="dialog" aria-label="Bæta við tíma" onSubmit={(e) => { e.preventDefault(); addClass() }}>
            <div className="row" style={{ justifyContent: 'space-between' }}><h2 className="display" style={{ margin: 0, fontSize: 30 }}>Bæta við tíma</h2><button type="button" className="icon-btn" aria-label="Loka" onClick={() => setNc(null)}><Icon name="x" /></button></div>
            <div className="muted" style={{ fontSize: 14, marginTop: 4 }}>Stakur aukatími. Hann bætist ekki við föstu tímatöfluna.</div>
            <label className="field" style={{ marginTop: 16 }}><span>Námskeið</span>
              <select className="select" value={nc.program_id} onChange={(e) => setNc({ ...nc, program_id: Number(e.target.value) })}>{(programs ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </label>
            <label className="field" style={{ marginTop: 12 }}><span>Nafn á tímanum (valfrjálst)</span><input className="input" value={nc.title} placeholder={programs?.find((p) => p.id === nc.program_id)?.name} onChange={(e) => setNc({ ...nc, title: e.target.value })} /></label>
            <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr', gap: 12, marginTop: 12 }}>
              <label className="field"><span>Dagur</span><input className="input" type="date" min={today()} value={nc.day} onChange={(e) => setNc({ ...nc, day: e.target.value })} /></label>
              <label className="field"><span>Klukkan</span><input className="input" inputMode="numeric" placeholder="12:00" value={nc.time} onChange={(e) => setNc({ ...nc, time: e.target.value.replace('.', ':') })} /></label>
              <label className="field"><span>Lengd (mín.)</span><input className="input" type="number" min={15} step={5} value={nc.mins} onChange={(e) => setNc({ ...nc, mins: Number(e.target.value) || 60 })} /></label>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: 12, marginTop: 12 }}>
              <label className="field"><span>Hámark</span><input className="input" type="number" min={1} placeholder={String(programs?.find((p) => p.id === nc.program_id)?.default_cap ?? '')} value={nc.cap} onChange={(e) => setNc({ ...nc, cap: e.target.value })} /></label>
              <label className="field"><span>Þjálfari</span>
                <select className="select" value={nc.coach_id} onChange={(e) => setNc({ ...nc, coach_id: e.target.value })}><option value="">Ekki ákveðið</option>{(staff ?? []).map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select>
              </label>
            </div>
            <div className="muted" style={{ fontSize: 13, marginTop: 10 }}>Bókanir opna samkvæmt bókunarstillingum (t.d. kl. 12:00 daginn áður).</div>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 20 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setNc(null)}>Hætta við</button>
              <button className="btn btn-primary">Bæta við tíma</button>
            </div>
          </form>
        </>
      )}
      {ec && (
        <>
          <button className="modal-back" aria-label="Loka" onClick={() => setEc(null)} />
          <form className="modal" role="dialog" aria-label="Breyta tíma" onSubmit={async (e) => {
            e.preventDefault()
            try {
              if (ec.title.trim() !== ec.oldTitle) await api.renameClass(ec.id, ec.title.trim() || null)
              if (ec.coach_id !== ec.oldCoach) await api.setCoach(ec.id, ec.coach_id || null)
              if (ec.cap !== ec.oldCap && ec.cap > 0) await api.setCap(ec.id, ec.cap, 'one')
              toast('Tími uppfærður'); setEc(null); refresh()
            } catch (er) { toast(errMsg(er)) }
          }}>
            <div className="row" style={{ justifyContent: 'space-between' }}><h2 className="display" style={{ margin: 0, fontSize: 30 }}>Breyta tíma</h2><button type="button" className="icon-btn" aria-label="Loka" onClick={() => setEc(null)}><Icon name="x" /></button></div>
            <label className="field" style={{ marginTop: 16 }}><span>Nafn á tímanum</span><input className="input" value={ec.title} placeholder={ec.base} onChange={(e) => setEc({ ...ec, title: e.target.value })} autoFocus /></label>
            <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>Autt = nafn námskeiðsins ({ec.base}).</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 12, marginTop: 14 }}>
              <label className="field"><span>Þjálfari</span>
                <select className="select" value={ec.coach_id} onChange={(e) => setEc({ ...ec, coach_id: e.target.value })}><option value="">Enginn þjálfari (ekki ákveðið)</option>{(staff ?? []).map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select>
              </label>
              <label className="field"><span>Hámark</span><input className="input" type="number" min={1} value={ec.cap} onChange={(e) => setEc({ ...ec, cap: Number(e.target.value) })} /></label>
            </div>
            <div className="muted" style={{ fontSize: 13, marginTop: 10 }}>Gildir bara fyrir þennan tíma. Ef plássum fjölgar fer fólk sjálfkrafa inn af biðlista.</div>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 20 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setEc(null)}>Hætta við</button>
              <button className="btn btn-primary">Vista</button>
            </div>
          </form>
        </>
      )}
    </>
  )
}
