import { useState } from 'react'
import { useApp } from '../ctx'
import { errMsg, today } from '../util'

const PICKS = [50, 100, 150, 200]

/** Iðkandi velur hversu margar æfingar hann stefnir á yfir árið */
export default function GoalSheet({ done, auto, onClose }: { done: number; auto: number; onClose: () => void }) {
  const { api, me, reloadMe, toast } = useApp()
  const [v, setV] = useState(me.year_goal ? String(me.year_goal) : '')
  const [busy, setBusy] = useState(false)
  const n = Math.round(Number(v)), ok = n >= 1 && n <= 730

  async function save(goal: number | null) {
    setBusy(true)
    try { await api.updateProfile(me.id, { year_goal: goal }); reloadMe?.(); toast(goal ? `Markmiðið er ${goal} æfingar á árinu` : 'Appið velur markmiðið'); onClose() }
    catch (e) { const m = errMsg(e); toast(/year_goal/.test(m) ? 'Markmið opnast eftir næstu uppfærslu' : m) }
    finally { setBusy(false) }
  }

  // Um það bil hversu oft í viku, miðað við það sem eftir er af árinu
  const t = new Date(today() + 'T00:00:00Z'), weeks = Math.max(1, (Date.UTC(t.getUTCFullYear() + 1, 0, 1) - t.getTime()) / 6048e5)
  const perWeek = Math.max(0, n - done) / weeks

  return (
    <>
      <button className="sheet-back" aria-label="Loka" onClick={onClose} />
      <form className="sheet" role="dialog" aria-label="Markmið ársins" onSubmit={(e) => { e.preventDefault(); if (ok) save(n) }}>
        <div className="grip" />
        <div style={{ fontWeight: 700, fontSize: 22 }}>Markmið ársins</div>
        <div className="muted" style={{ marginTop: 4 }}>Hvað viltu mæta á margar æfingar á árinu {today().slice(0, 4)}?</div>
        <div className="chips" style={{ marginTop: 18 }}>
          {PICKS.map((p) => <button type="button" key={p} className={'chip' + (n === p ? ' on' : '')} style={{ flex: 1, justifyContent: 'center', height: 46 }} aria-pressed={n === p} onClick={() => setV(String(p))}>{p}</button>)}
        </div>
        <label className="field" style={{ marginTop: 14 }}><span>Eða skrifaðu töluna</span>
          <input className="input" type="number" inputMode="numeric" min={1} max={730} value={v} placeholder={`T.d. ${auto}`} onChange={(e) => setV(e.target.value)} />
        </label>
        <div className="muted" style={{ marginTop: 10, minHeight: 20, fontSize: 14 }}>
          {!ok ? '' : n <= done ? 'Þú ert þegar búin/n að ná þessu!' : perWeek > 7 ? 'Þetta næst varla fyrir áramót, en talan gildir líka á næsta ári.' : `Það er um ${perWeek < 1 ? 'ein æfing eða færri' : String(Math.round(perWeek * 10) / 10).replace('.', ',') + ' æfingar'} á viku til áramóta.`}
        </div>
        <button className="btn btn-primary btn-block" style={{ marginTop: 14 }} disabled={!ok || busy}>Vista</button>
        {me.year_goal != null && <button type="button" className="btn btn-ghost btn-block" style={{ marginTop: 10 }} disabled={busy} onClick={() => save(null)}>Láta appið velja</button>}
      </form>
    </>
  )
}
