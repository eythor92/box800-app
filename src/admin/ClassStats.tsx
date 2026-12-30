import { useMemo, useState } from 'react'
import type { ClassRow } from '../api'
import { useData } from '../ctx'
import { addDays, cap1, dayKey, DAYS_LONG, DAYS_SHORT, dayStart, shortTime, weekdayIdx } from '../util'

const OPENED = '2026-11-01' // engin gögn eru eldri en appið
const num = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',')
const ON_DAY = ['á mánudögum', 'á þriðjudögum', 'á miðvikudögum', 'á fimmtudögum', 'á föstudögum', 'á laugardögum', 'á sunnudögum']

interface Slot { key: string; pid: number; program: string; color: string; wd: number; time: string; n: number; visits: number; cap: number }
const avg = (s: { visits: number; n: number }) => (s.n ? s.visits / s.n : 0)

/** Aðsókn: hvaða tímar og dagar eru vinsælastir og hversu margir mæta að meðaltali */
export default function ClassStats({ from, to }: { from: string; to: string }) {
  const start = from < OPENED ? OPENED : from
  const { data } = useData(async (a) => {
    // Sótt í átta vikna bútum, svo löng tímabil komist öll til skila
    const parts: Promise<ClassRow[]>[] = []
    for (let d = start; d <= to; d = addDays(d, 56)) {
      const end = addDays(d, 56) > to ? addDays(to, 1) : addDays(d, 56)
      parts.push(a.classList(dayStart(d), dayStart(end)))
    }
    const now = new Date().toISOString()
    return (await Promise.all(parts)).flat().filter((c) => !c.cancelled && new Date(c.starts_at).toISOString() < now)
  }, [start, to])
  const [prog, setProg] = useState<number | null>(null)
  const [least, setLeast] = useState(false)
  const [all, setAll] = useState(false)
  const [cell, setCell] = useState<string | null>(null)

  const programs = useMemo(() => {
    const m = new Map<number, string>(); (data ?? []).forEach((c) => { if (!m.has(c.program_id)) m.set(c.program_id, c.program) }); return [...m]
  }, [data])
  const v = useMemo(() => {
    const slots = new Map<string, Slot>(), days = Array.from({ length: 7 }, () => ({ visits: 0, dates: new Set<string>() }))
    for (const c of data ?? []) {
      if (prog != null && c.program_id !== prog) continue
      const k = dayKey(new Date(c.starts_at)), wd = weekdayIdx(k), time = shortTime(c.starts_at), key = `${c.program_id}|${wd}|${time}`
      const s = slots.get(key) ?? { key, pid: c.program_id, program: c.program, color: c.color, wd, time, n: 0, visits: 0, cap: 0 }
      s.n++; s.visits += c.booked; s.cap += c.cap; slots.set(key, s)
      days[wd].visits += c.booked; days[wd].dates.add(k)
    }
    const list = [...slots.values()]
    const mins = (t: string) => Number(t.split(':')[0]) * 60 + Number(t.split(':')[1])
    const times = [...new Set(list.map((s) => s.time))].sort((a, b) => mins(a) - mins(b))
    const cells = new Map<string, { n: number; visits: number }>()
    for (const s of list) { const k = `${s.wd}|${s.time}`, c = cells.get(k) ?? { n: 0, visits: 0 }; c.n += s.n; c.visits += s.visits; cells.set(k, c) }
    const perDay = days.map((d) => (d.dates.size ? d.visits / d.dates.size : null))
    return { list, times, cells, max: Math.max(1, ...[...cells.values()].map(avg)), perDay, maxDay: Math.max(1, ...perDay.map((x) => x ?? 0)) }
  }, [data, prog])

  if (!data) return <section className="a-card" style={{ marginTop: 16 }}><h2 className="mp-h" style={{ marginTop: 0 }}>Aðsókn í tíma</h2><div className="spinner" /></section>
  const total = v.list.reduce((n, s) => n + s.visits, 0)
  const best = [...v.list].sort((a, b) => avg(b) - avg(a) || b.visits - a.visits)
  const bestDay = v.perDay.reduce<number>((b, x, i) => ((x ?? -1) > (v.perDay[b] ?? -1) ? i : b), 0)
  const ranked = least ? [...best].reverse() : best
  const picked = cell ? v.list.filter((s) => `${s.wd}|${s.time}` === cell).sort((a, b) => avg(b) - avg(a)) : []

  return (
    <>
      <h2 className="cst-title">Aðsókn í tíma</h2>
      {programs.length > 1 && (
        <div className="chips a-filter" role="group" aria-label="Námskeið">
          <button className={`chip${prog == null ? ' on' : ''}`} onClick={() => { setProg(null); setCell(null) }}>Öll</button>
          {programs.map(([id, name]) => <button key={id} className={`chip${prog === id ? ' on' : ''}`} onClick={() => { setProg(id); setCell(null) }}>{name}</button>)}
        </div>
      )}
      {!total ? <section className="a-card" style={{ marginTop: 12 }}><div className="muted">Engar mætingar á þessu tímabili enn. Hér sérðu vinsælustu tímana um leið og fólk fer að bóka.</div></section> : (
        <>
          <div className="ins-stats cst-top">
            <div><span>Vinsælasti tíminn</span><b>{best[0].time}</b><small>{best[0].program} {ON_DAY[best[0].wd]}, {num(avg(best[0]))} að meðaltali</small></div>
            <div><span>Vinsælasti dagurinn</span><b>{cap1(DAYS_LONG[bestDay])}</b><small>{num(v.perDay[bestDay] ?? 0)} mætingar á dag að meðaltali</small></div>
          </div>
          <div className="ins-grid">
            <section className="a-card">
              <h2 className="mp-h" style={{ margin: 0 }}>Meðalfjöldi í tíma</h2>
              <div className="muted" style={{ fontSize: 14 }}>Ýttu á reit til að sjá nánar.</div>
              <table className="heat">
                <thead><tr><th><span className="sr">Klukkan</span></th>{DAYS_SHORT.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
                <tbody>
                  {v.times.map((t) => (
                    <tr key={t}>
                      <th scope="row">{t}</th>
                      {DAYS_SHORT.map((d, wd) => {
                        const k = `${wd}|${t}`, c = v.cells.get(k)
                        if (!c) return <td key={d} />
                        const a = avg(c), p = Math.round((a / v.max) * 100)
                        return (
                          <td key={d}>
                            <button className={(p > 50 ? 'ink' : '') + (cell === k ? ' on' : '')} style={{ background: `color-mix(in oklab, var(--accent) ${p}%, var(--soft-2))` }}
                              aria-label={`${d} ${t}: ${num(a)} að meðaltali`} aria-pressed={cell === k} title={`${d} ${t}: ${num(a)} að meðaltali`} onClick={() => setCell(cell === k ? null : k)}>{Math.round(a)}</button>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              {picked.length > 0 && (
                <div className="heat-info" role="status">
                  <b>{cap1(DAYS_LONG[picked[0].wd])} kl. {picked[0].time}</b>
                  {picked.map((s) => <div key={s.key}><span className="dot" style={{ background: s.color }} />{s.program}: <b>{num(avg(s))}</b> af {Math.round(s.cap / s.n)} að meðaltali <span className="muted">({s.n} {s.n % 10 === 1 && s.n % 100 !== 11 ? 'tími' : 'tímar'})</span></div>)}
                </div>
              )}
            </section>

            <section className="a-card">
              <h2 className="mp-h" style={{ margin: 0 }}>Mætingar eftir dögum</h2>
              <div className="muted" style={{ fontSize: 14 }}>Meðalfjöldi yfir allan daginn.</div>
              <div style={{ marginTop: 12 }}>
                {v.perDay.map((x, i) => x != null && (
                  <div key={i} className="hb"><span>{DAYS_SHORT[i]}</span><i><u style={{ width: `${(x / v.maxDay) * 100}%` }} /></i><b>{num(x)}</b></div>
                ))}
              </div>
            </section>

            <section className="a-card">
              <div className="row" style={{ justifyContent: 'space-between', gap: 10 }}>
                <h2 className="mp-h" style={{ margin: 0 }}>{least ? 'Minnst sóttu tímarnir' : 'Vinsælustu tímarnir'}</h2>
                <button className="link" style={{ fontSize: 14 }} onClick={() => setLeast(!least)}>{least ? 'Sýna vinsælustu' : 'Sýna minnst sóttu'}</button>
              </div>
              {ranked.slice(0, all ? undefined : 6).map((s, i) => (
                <div key={s.key} className="cst-row">
                  <span className="rk">{i + 1}.</span>
                  <span className="grow"><b>{DAYS_SHORT[s.wd]} {s.time}</b> <span className="muted">{s.program}</span>
                    <i><u style={{ width: `${Math.min(100, (s.visits / s.cap) * 100)}%` }} /></i></span>
                  <span className="n"><b>{num(avg(s))}</b><small>af {Math.round(s.cap / s.n)}</small></span>
                </div>
              ))}
              {ranked.length > 6 && <button className="btn btn-ghost btn-sm" style={{ marginTop: 12 }} onClick={() => setAll(!all)}>{all ? 'Sýna færri' : `Sýna alla (${ranked.length})`}</button>}
            </section>
          </div>
          <div className="muted" style={{ fontSize: 13, marginTop: 10 }}>Aflýstir tímar og fjarvistir teljast ekki með.</div>
        </>
      )}
    </>
  )
}
