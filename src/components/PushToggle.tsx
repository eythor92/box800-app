import { useEffect, useState } from 'react'
import { useApp, useData } from '../ctx'
import { Icon } from './Icon'
import { errMsg } from '../util'
import { disablePush, enablePush, pushState, type PushState } from '../push'

function usePush() {
  const { api, toast } = useApp()
  const { data: key } = useData((a) => a.pushKey(), [], 'pushkey')
  const [state, setState] = useState<PushState>()
  const [busy, setBusy] = useState(false)
  const read = () => pushState().then(setState, () => setState('none'))
  useEffect(() => { read() }, [])
  async function set(on: boolean) {
    if (!key || busy) return
    setBusy(true)
    try {
      if (on) { await enablePush(api, key); toast('Tilkynningar eru komnar á') } else { await disablePush(api); toast('Slökkt á tilkynningum í þessu tæki') }
    } catch (e) { toast(errMsg(e)) } finally { setBusy(false); read() }
  }
  return { key, state, busy, set }
}

/** Rofi í prófílnum */
export default function PushToggle() {
  const { key, state, busy, set } = usePush()
  if (!key || !state || state === 'none') return null
  return (
    <div className="card row" style={{ marginTop: 18, gap: 14 }}>
      <span className="grow">
        <b>Tilkynningar í símann</b>
        <span className="muted" style={{ display: 'block', fontSize: 14, marginTop: 2 }}>
          {state === 'install' ? 'Settu appið fyrst á heimaskjáinn: ýttu á deilitakkann í Safari og veldu „Bæta á heimaskjá“. Opnaðu það svo þaðan.'
            : state === 'denied' ? 'Lokað er á tilkynningar. Kveiktu á þeim fyrir BOX800 í stillingum símans.'
            : 'Þegar tíma er aflýst eða þú færð pláss af biðlista.'}
        </span>
      </span>
      {(state === 'on' || state === 'off') && <button className="switch" role="switch" aria-checked={state === 'on'} aria-label="Tilkynningar í símann" disabled={busy} onClick={() => set(state !== 'on')} />}
    </div>
  )
}

/** Boð á forsíðunni, þar til svarað er */
export function PushInvite() {
  const { key, state, busy, set } = usePush()
  const [gone, setGone] = useState(() => { try { return !!localStorage.getItem('box800-push-nei') || localStorage.getItem('box800-push') === 'off' } catch { return true } })
  if (gone || !key || state !== 'off') return null
  const no = () => { setGone(true); try { localStorage.setItem('box800-push-nei', '1') } catch { /* */ } }
  return (
    <div style={{ padding: '12px 16px 0' }}>
      <section className="card">
        <div className="row" style={{ gap: 14, alignItems: 'flex-start' }}>
          <Icon name="bell" size={24} />
          <span className="grow"><b>Viltu tilkynningar í símann?</b><span className="muted" style={{ display: 'block', fontSize: 14, marginTop: 2 }}>Við látum þig vita ef tíma er aflýst eða þú færð pláss af biðlista.</span></span>
        </div>
        <div className="row" style={{ gap: 10, marginTop: 14 }}>
          <button className="btn btn-primary btn-sm grow" disabled={busy} onClick={() => set(true)}>{busy ? 'Augnablik…' : 'Kveikja'}</button>
          <button className="btn btn-ghost btn-sm grow" disabled={busy} onClick={no}>Ekki núna</button>
        </div>
      </section>
    </div>
  )
}
