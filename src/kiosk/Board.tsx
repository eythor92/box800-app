import { useEffect, useState } from 'react'
import type { Workout } from '../api'
import { useData } from '../ctx'
import { Avatar } from '../components/Icon'
import { compKey, compTitle, fmtResult, kindOf, placings, rankCmp } from '../score'
import { useNow } from './shared'

const TURN = 20   // sekúndur á hverjum hluta þegar æfingin er með fleiri en einn hluta með skori

/** Stigatafla á skjá: uppfærist sjálf og skiptir á milli hluta æfingarinnar nema einhver hafi valið hluta */
export default function Board({ w, scale }: { w: Workout; scale: number }) {
  const parts = w.components.map((c, i) => ({ c, i })).filter(({ c }) => kindOf(c) && kindOf(c) !== 'done')
  const [sel, setSel] = useState(0)
  const [held, setHeld] = useState(false)
  const n = parts.length
  useEffect(() => {
    if (held || n < 2) return
    const t = setInterval(() => setSel((x) => (x + 1) % n), TURN * 1000)
    return () => clearInterval(t)
  }, [held, n])
  // Eftir 2 mínútur heldur skjárinn áfram að skipta sjálfur
  useEffect(() => { if (!held) return; const t = setTimeout(() => setHeld(false), 120000); return () => clearTimeout(t) }, [held, sel])

  const cur = parts[Math.min(sel, n - 1)], key = cur ? compKey(cur.c, cur.i) : ''
  const beat = Math.floor(+useNow(15000) / 15000)
  const { data } = useData(async (a) => ({ key, rows: key && w.id ? await a.leaderboard(w.id, key) : [] }), [w.id, key, beat])
  const rows = data?.key === key ? [...data.rows].sort(rankCmp) : undefined
  const ranks = placings(rows ?? [])
  if (!cur) return <div className="cb-none" style={{ margin: 'auto' }}>Enginn hluti æfingarinnar er með skori</div>

  return (
    <div className="kb" style={{ zoom: scale }}>
      {n > 1 && (
        <div className="kb-parts">
          {parts.map((p, j) => <button key={j} className={j === sel ? 'on' : ''} aria-pressed={j === sel} onClick={() => { setSel(j); setHeld(true) }}>{p.c.title || compTitle(p.c)}</button>)}
        </div>
      )}
      {n === 1 && <div className="kb-title">{cur.c.title || compTitle(cur.c)}</div>}
      {rows?.length === 0 && <div className="cb-none" style={{ padding: '40px 0', textAlign: 'center' }}>Engin skor skráð enn</div>}
      <ol className="kb-list">
        {rows?.map((r, i) => (
          <li key={r.profile_id} className={i < 3 ? 'top' : ''}>
            <span className="rk">{ranks[i]}</span>
            <Avatar src={r.avatar_url} name={r.full_name} size={46} />
            <span className="nm">{r.full_name}{r.rx && <em>{r.rx}</em>}</span>
            <b>{r.kind === 'weight' ? fmtResult({ ...r, sets: null, reps: null }) : fmtResult(r)}</b>
          </li>
        ))}
      </ol>
    </div>
  )
}
