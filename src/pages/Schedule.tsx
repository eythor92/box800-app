import { useMemo, useState } from 'react'
import type { ClassRow } from '../api'
import { useData } from '../ctx'
import { Avatar, Icon } from '../components/Icon'
import ProgPicker from '../components/ProgPicker'
import ClassSheet, { classState } from '../components/ClassSheet'
import { addDays, dayKey, dayStart, DAYS_SHORT, minutesBetween, mondayOf, parseDay, shortTime, today } from '../util'
import { useLocked } from '../locked'
import { useSwipeDays } from '../swipe'

export function ClassRowView({ c, onOpen }: { c: ClassRow; onOpen: () => void }) {
  const st = classState(c)
  const locked = useLocked().has(c.program_id) && !c.my_status
  return (
    <button className={`class-row${st.past && !st.booked ? ' past' : ''}`} onClick={onOpen}>
      <div className="time"><b>{shortTime(c.starts_at)}</b><span>{minutesBetween(c.starts_at, c.ends_at)} mín</span></div>
      <div className="grow">
        <div className="row" style={{ gap: 8 }}>
          {c.color && c.color !== '#c0c7d1' && <span className="dot" style={{ background: c.color }} />}
          <span className="name ellipsis">{c.program}</span>
        </div>
        <div className="meta"><Icon name="people" size={18} />{c.booked} | {c.cap}{c.waiting && !st.past ? `  ·  ${c.waiting} á biðlista` : ''}{locked && !st.past ? '  ·  Aðeins skráðir' : ''}</div>
      </div>
      {st.badge ? <span className={`badge ${st.badge.cls}`}>{st.badge.text}</span> : <Avatar zoom src={c.coach_avatar} name={c.coach_name ?? '?'} />}
    </button>
  )
}

export function DayBar({ week, day, setDay }: { week: string; day: string; setDay: (d: string) => void }) {
  return (
    <div className="daybar">
      {DAYS_SHORT.map((d, i) => {
        const k = addDays(week, i)
        return (
          <button key={k} className={(k === day ? 'on' : '') + (k === today() ? ' now' : '')} onClick={() => setDay(k)} aria-label={`${d} ${parseDay(k).getUTCDate()}.${k === today() ? ', í dag' : ''}`} aria-pressed={k === day}>
            <span className="d">{d}</span><span className="n">{parseDay(k).getUTCDate()}</span>
          </button>
        )
      })}
    </div>
  )
}

export default function Schedule() {
  const [day, setDay] = useState(today())
  useSwipeDays(() => setDay((d) => addDays(d, 1)), () => setDay((d) => addDays(d, -1)))
  const [prog, setProg] = useState<number | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const week = mondayOf(day)
  const { data, error } = useData((a) => a.classList(dayStart(week), dayStart(addDays(week, 7))), [week], 'classes')
  const classes = useMemo(() => (data ?? []).filter((c) => dayKey(new Date(c.starts_at)) === day && (prog == null || c.program_id === prog)), [data, day, prog])
  const programs = useMemo(() => {
    const m = new Map<number, string>(); (data ?? []).forEach((c) => m.set(c.program_id, c.program)); return [...m]
  }, [data])
  const colors = useMemo(() => new Map((data ?? []).map((c) => [c.program_id, c.color])), [data])
  const sel = (data ?? []).find((c) => c.id === open)

  return (
    <>
      <div className="tt-top">
        <ProgPicker value={prog} all="Allir tímar" options={programs.map(([id, name]) => ({ id, name, color: colors.get(id) }))} onChange={setProg}
          onWeek={(n) => setDay(addDays(week, 7 * n))} />
        <DayBar week={week} day={day} setDay={setDay} />
      </div>
      {error && <div className="error" style={{ margin: 16 }}>{error}</div>}
      {!data && !error && <div className="spinner" />}
      {data && classes.length === 0 && <div className="empty" style={{ margin: 16 }}>Engir tímar þennan dag.</div>}
      {classes.map((c) => <ClassRowView key={c.id} c={c} onOpen={() => setOpen(c.id)} />)}
      {sel && <ClassSheet c={sel} onClose={() => setOpen(null)} />}
    </>
  )
}
