import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../ctx'
import { Icon } from '../components/Icon'
import { fullscreen, useLocal, useWakeLock } from './shared'
import { PANEL_NAMES, type PanelCfg, type PanelType } from './panel'
import Coachboard from './Coachboard'
import { forceDark } from '../theme'
import WorkoutPanel from './WorkoutPanel'

interface Layout { panels: PanelCfg[]; split: number; rail: boolean }
const P = (type: PanelType, zoom = 1): PanelCfg => ({ type, zoom, prog: 0, autoDay: true })
const TEMPLATES: { id: string; name: string; desc: string; panels: PanelCfg[] }[] = [
  { id: 'innskraning', name: 'Innskráning', desc: 'Iðkendur skrá sig inn, mæting', panels: [P('coachboard')] },
  { id: 'aefing', name: 'Æfing', desc: 'Æfing dagsins á sjónvarp', panels: [P('workout')] },
  { id: 'baedi', name: 'Innskráning + æfing', desc: 'Bæði hlið við hlið', panels: [P('coachboard'), P('workout')] },
  { id: 'stigatafla', name: 'Stigatafla', desc: 'Skor dagsins á sjónvarp', panels: [P('leaderboard')] },
  { id: 'aefing-stigatafla', name: 'Æfing + stigatafla', desc: 'Æfingin og skorin saman', panels: [P('workout'), P('leaderboard')] },
]

/**
 * Stöðvarskjár: hvert tæki á stöðinni (tölva, sjónvarp) velur sína uppsetningu og man hana.
 * Hægt að opna beint: #/kiosk?t=innskraning, #/kiosk?t=aefing, #/kiosk?t=baedi
 */
export default function KioskPlus() {
  const { me } = useApp()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  useWakeLock()
  useEffect(() => { forceDark(true); return () => forceDark(false) }, [])
  const [layout, setLayout] = useLocal<Layout | { panels: null; split: number; rail: boolean }>('box800-kioskplus', { panels: null, split: 0.62, rail: true })
  const [setup, setSetup] = useState(false)
  const [fs, setFs] = useState(!!document.fullscreenElement)
  useEffect(() => { const f = () => setFs(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f) }, [])

  const use = (id: string) => {
    const t = TEMPLATES.find((x) => x.id === (id === 'coachboard' ? 'innskraning' : id))
    if (t) { setLayout({ ...layout, panels: t.panels.map((p) => ({ ...p })), split: t.panels.length > 1 ? 0.62 : layout.split }); setSetup(false) }
  }
  useEffect(() => {
    const t = params.get('t')
    if (t) { use(t); setParams({}, { replace: true }) }
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps

  const panels = layout.panels
  const back = () => nav(me.role === 'owner' ? '/stjorn' : '/thjalfari')
  const setPanel = (i: number, c: PanelCfg) => panels && setLayout({ ...layout, panels: panels.map((p, j) => (j === i ? c : p)) })
  const remove = (i: number) => panels && setLayout({ ...layout, panels: panels.length > 1 ? panels.filter((_, j) => j !== i) : null })
  const add = () => panels && panels.length < 2 && setLayout({ ...layout, panels: [...panels, P(panels[0].type === 'workout' ? 'leaderboard' : 'workout')] })

  // Skilrúm milli glugga (dregið með mús eða fingri)
  const wrap = useRef<HTMLDivElement>(null)
  const drag = (e: React.PointerEvent) => {
    const el = wrap.current
    if (!el) return
    (e.target as HTMLElement).setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect()
      setLayout({ ...layout, split: Math.min(0.85, Math.max(0.15, (ev.clientX - r.left) / r.width)) })
    }
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }

  const showSetup = setup || !panels
  const rail = layout.rail && !(fs && panels)
  return (
    <div className="kp">
      <div className="kp-stage" ref={wrap}>
        {!panels && (
          <div className="kp-splash">
            <img src="myndir/logo-white.png" alt="BOX800" />
            <div className="muted" style={{ marginTop: 24, fontSize: 18, fontWeight: 600 }}>Stöðvarskjár</div>
          </div>
        )}
        {panels?.map((p, i) => {
          const props = { zoom: p.zoom, cfg: p, setCfg: (c: PanelCfg) => setPanel(i, c), onRemove: () => remove(i) }
          return (
            <div key={i} style={{ display: 'contents' }}>
              {i === 1 && <div className="kp-divider" role="separator" aria-orientation="vertical" aria-label="Draga til að breyta stærð" onPointerDown={drag}><span /></div>}
              <div className="kp-slot" style={{ flex: panels.length === 1 ? 1 : `0 0 calc(${(i === 0 ? layout.split : 1 - layout.split) * 100}% - 6px)` }}>
                {p.type === 'coachboard' ? <Coachboard {...props} /> : <WorkoutPanel {...props} />}
              </div>
            </div>
          )
        })}
      </div>

      {showSetup && (
        <aside className="kp-setup" aria-label="Uppsetning stöðvarskjás">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <b style={{ fontSize: 18 }}>Settu upp stöðvarskjáinn</b>
            {panels && <button className="kp-mini" aria-label="Loka" onClick={() => setSetup(false)}><Icon name="x" /></button>}
          </div>
          <p className="muted" style={{ fontSize: 14 }}>Veldu uppsetningu fyrir þennan skjá. Tækið man valið, svo næst opnast hún sjálfkrafa.</p>
          <div className="cb-h" style={{ marginTop: 10 }}>Sniðmát</div>
          <div className="kp-tpls">
            {TEMPLATES.map((t) => (
              <button key={t.id} className="kp-tpl" onClick={() => use(t.id)}>
                <b>{t.name}</b>
                <small>{t.desc}</small>
              </button>
            ))}
          </div>
          <div className="muted kp-big" style={{ fontSize: 13, marginTop: 18 }}>
            Bein slóð fyrir sjónvarp: <code>#/kiosk?t=aefing</code><br />Fyrir stigatöflu: <code>#/kiosk?t=stigatafla</code><br />Fyrir innskráningartölvu: <code>#/kiosk?t=innskraning</code>
          </div>
        </aside>
      )}

      {rail ? (
        <nav className="kp-rail" aria-label="Valmynd stöðvarskjás">
          <button onClick={() => setSetup(!setup)}><Icon name="gear" /><span>Uppsetning</span></button>
          <button className="kp-big" onClick={add} disabled={!panels || panels.length >= 2}><Icon name="plus" /><span>Bæta við glugga</span></button>
          <button onClick={() => { setLayout({ ...layout, panels: null }); setSetup(true) }}><Icon name="grid" /><span>Nýtt</span></button>
          <button className="kp-big" onClick={fullscreen}><Icon name="up" /><span>{fs ? 'Hætta fullum skjá' : 'Fullur skjár'}</span></button>
          <hr />
          {panels && panels.map((p, i) => <div key={i} className="kp-rail-note">{i + 1}. {PANEL_NAMES[p.type]}</div>)}
          <div className="kp-big" style={{ flex: 1 }} />
          <button className="kp-big" onClick={() => setLayout({ ...layout, rail: false })}><Icon name="next" /><span>Fela stiku</span></button>
          <button onClick={back}><Icon name="back" /><span>Til baka</span></button>
        </nav>
      ) : (
        <button className="kp-rail-tab" aria-label="Sýna valmynd" onClick={() => { if (fs) fullscreen(); setLayout({ ...layout, rail: true }) }}><Icon name="back" size={18} /></button>
      )}
    </div>
  )
}
