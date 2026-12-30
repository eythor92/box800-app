import { useEffect, useState } from 'react'
import type { Profile } from '../api'
import { useApp, useData } from '../ctx'
import AvatarUpload from '../components/AvatarUpload'
import { dayLabel, errMsg, today } from '../util'
import BirthInput, { birthToIso, isoToBirth } from '../components/BirthInput'
import PushToggle from '../components/PushToggle'
import { getThemePref, setThemePref, type ThemePref } from '../theme'

/** Prófíllinn minn: mynd, nafn og sími. Iðkandi breytir sjálfur. */
export default function MyProfile() {
  const { api, me, toast, refresh, reloadMe } = useApp()
  const { data: p } = useData((a) => a.getProfile(me.id), [me.id])
  const { data: ms } = useData((a) => a.membershipsOf(me.id), [me.id])
  const { data: cards } = useData((a) => a.myPunchCards())
  const card = cards?.find((k) => k.punches > 1)
  const [f, setF] = useState<Partial<Profile>>({})
  const [birth, setBirth] = useState('')
  const [busy, setBusy] = useState(false)
  const [theme, setTheme] = useState<ThemePref>(getThemePref)
  const pickTheme = (t: ThemePref) => { setTheme(t); setThemePref(t) }
  useEffect(() => { if (p) setF({ full_name: p.full_name, phone: p.phone, gender: p.gender }); if (p) setBirth(isoToBirth(p.birth_date)) }, [p])
  const live = (ms ?? []).find((m) => m.status === 'active' && (!m.ends_on || m.ends_on >= today()))

  async function save() {
    if (!f.full_name?.trim()) { toast('Nafn vantar'); return }
    const iso = birth ? birthToIso(birth) : null
    if (birth && !iso) { toast('Athugaðu fæðingardaginn, hann á að vera dd.mm.áááá'); return }
    setBusy(true)
    try {
      await api.updateProfile(me.id, { full_name: f.full_name.trim(), phone: f.phone?.trim() || null, gender: f.gender || null, birth_date: iso })
      toast('Vistað'); refresh(); reloadMe?.()
    } catch (e) { toast(errMsg(e)) } finally { setBusy(false) }
  }
  const inp = (k: keyof Profile, label: string, type = 'text') => (
    <label className="field" style={{ marginTop: 12 }}><span>{label}</span><input className="input" type={type} value={(f[k] as string) ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  )

  return (
    <div style={{ padding: '20px 16px 30px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <AvatarUpload profileId={me.id} src={me.avatar_url} name={me.full_name || me.email || '?'} size={120} />
        <div className="muted" style={{ fontSize: 13 }}>Ýttu á myndina til að setja inn mynd af þér</div>
        <div className="display" style={{ fontSize: 28, textAlign: 'center' }}>{me.full_name || 'Nafnlaus'}</div>
        <div className="muted">{me.email}</div>
      </div>

      <div className="stat" style={{ marginTop: 18 }}>
        <div className="k">Áskrift</div>
        <div className="v" style={{ fontSize: 16 }}>{ms ? (live ? `${live.plan} · ${live.ends_on ? 'gildir til ' + dayLabel(live.ends_on) : 'endurnýjast'}` : 'Engin virk áskrift') : '…'}</div>
        {card && <div className="muted" style={{ fontSize: 14, marginTop: 4 }}>{Math.max(0, card.punches - card.used - card.booked_ahead)} af {card.punches} skiptum eftir</div>}
        {ms && !live && <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>Til að bóka tíma þarf áskrift. Hafðu samband við BOX800 eða keyptu kort í vefverslun Abler.</div>}
      </div>

      <PushToggle />

      <div className="label" style={{ marginTop: 20 }}>Útlit</div>
      <div className="chips" role="radiogroup" aria-label="Útlit" style={{ marginTop: 8 }}>
        {([['dark', 'Dökkt'], ['light', 'Ljóst'], ['system', 'Eins og síminn']] as [ThemePref, string][]).map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={theme === v} className={'chip' + (theme === v ? ' on' : '')} onClick={() => pickTheme(v)}>{l}</button>
        ))}
      </div>

      {inp('full_name', 'Fullt nafn')}
      {inp('phone', 'Farsími', 'tel')}
      <label className="field" style={{ marginTop: 12 }}><span>Fæðingardagur</span><BirthInput value={birth} onChange={setBirth} /></label>
      <label className="field" style={{ marginTop: 12 }}><span>Kyn</span>
        <select className="select" value={f.gender ?? ''} onChange={(e) => setF({ ...f, gender: (e.target.value || null) as Profile['gender'] })}>
          <option value="">Vil ekki segja</option><option value="kona">Kona</option><option value="karl">Karl</option><option value="annað">Annað</option>
        </select>
      </label>
      <button className="btn btn-primary btn-block" style={{ marginTop: 20 }} disabled={busy} onClick={save}>Vista</button>
    </div>
  )
}
