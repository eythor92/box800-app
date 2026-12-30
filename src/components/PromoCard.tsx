import { useEffect, useState } from 'react'
import type { Promo } from '../api'
import { useApp } from '../ctx'

/** Litur samstarfsaðilans, lesinn úr merkinu. solid = merkið er á lituðum grunni sem miðinn getur haldið áfram */
interface Look { bg: string; ink: string; solid: boolean }
const PLAIN: Look = { bg: '#c6ccd6', ink: '#101215', solid: false }
const looks = new Map<string, Look>()

function readLook(img: HTMLImageElement): Look {
  const w = 160, h = Math.max(1, Math.round((160 * img.naturalHeight) / Math.max(1, img.naturalWidth)))
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(img, 0, 0, w, h)
  const d = x.getImageData(0, 0, w, h).data
  const at = (px: number, py: number) => { const i = (py * w + px) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]] }
  const make = (r: number, g: number, b: number, solid: boolean): Look => {
    const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
    const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
    return { bg: `rgb(${r} ${g} ${b})`, ink: lum > 0.2 ? '#101215' : '#ffffff', solid }
  }
  // Sami litur í öllum hornum: grunnur merkisins
  const cor = [at(1, 1), at(w - 2, 1), at(1, h - 2), at(w - 2, h - 2)]
  const same = cor.every((k) => k[3] > 240 && k.every((v, i) => Math.abs(v - cor[0][i]) < 14))
  const [r0, g0, b0] = cor[0]
  if (same && Math.min(r0, g0, b0) < 238 && Math.max(r0, g0, b0) > 34) return make(r0, g0, b0, true)
  // Annars algengasti liturinn í merkinu sjálfu (ekki hvítt, svart eða grátt)
  const seen = new Map<string, { n: number; r: number; g: number; b: number }>()
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b, a] = [d[i], d[i + 1], d[i + 2], d[i + 3]]
    if (a < 200 || Math.max(r, g, b) - Math.min(r, g, b) < 36) continue
    const k = `${r >> 5},${g >> 5},${b >> 5}`, s = seen.get(k) ?? { n: 0, r: 0, g: 0, b: 0 }
    s.n++; s.r += r; s.g += g; s.b += b; seen.set(k, s)
  }
  // Skærir litir vega þyngra, annars vinna útþynntar brúnir stafanna
  const vivid = (s: { n: number; r: number; g: number; b: number }) => ((Math.max(s.r, s.g, s.b) - Math.min(s.r, s.g, s.b)) / s.n) ** 1.5
  const top = [...seen.values()].sort((a, b) => b.n * vivid(b) - a.n * vivid(a))[0]
  if (!top || top.n < 30) return PLAIN
  return make(Math.round(top.r / top.n), Math.round(top.g / top.n), Math.round(top.b / top.n), false)
}

function useLook(url: string | null): Look {
  const [look, setLook] = useState<Look>(() => (url && looks.get(url)) || PLAIN)
  useEffect(() => {
    if (!url) { setLook(PLAIN); return }
    const hit = looks.get(url)
    if (hit) { setLook(hit); return }
    let live = true
    const img = new Image(); img.crossOrigin = 'anonymous'
    img.onload = () => { let l = PLAIN; try { l = readLook(img) } catch { /* myndin leyfir ekki lestur */ } looks.set(url, l); if (live) setLook(l) }
    img.onerror = () => { if (live) setLook(PLAIN) }
    img.src = url
    return () => { live = false }
  }, [url])
  return look
}

/** Kynning frá samstarfsaðila sem gjafamiði: litur og merki aðilans, afslátturinn stór og kóðinn á rifmiðanum */
export default function PromoCard({ p, preview }: { p: Promo; preview?: boolean }) {
  const { api, toast } = useApp()
  const look = useLook(p.logo_url)
  const [copied, setCopied] = useState(false)
  const href = p.url ? (/^https?:\/\//i.test(p.url) ? p.url : 'https://' + p.url) : null
  // „20% afsláttur í vefverslun“ → stór tala og restin fyrir neðan
  const pct = p.title.match(/(\d{1,3})\s?%/)
  const rest = pct ? p.title.replace(pct[0], '').replace(/\s+/g, ' ').trim() : ''

  function copy(quiet = false) {
    if (!p.code) return
    const code = p.code
    navigator.clipboard?.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); if (quiet) toast(`Kóðinn ${code} er afritaður`) }, () => toast('Kóðinn: ' + code))
    if (!preview && !quiet) api.promoEvent(p.id, 'copy').catch(() => undefined)
  }

  return (
    <section className="tkt" style={{ '--p': look.bg, '--pi': look.ink } as React.CSSProperties} aria-label={`Tilboð frá ${p.partner}`}>
      <div className="tkt-main">
        <div className="tkt-head">
          {p.logo_url ? <span className={'tkt-logo' + (look.solid ? ' solid' : '')}><img src={p.logo_url} alt={p.partner} /></span> : <b>{p.partner}</b>}
          <span>Í samstarfi við BOX800</span>
        </div>
        {pct ? <div className="tkt-deal"><div className="tkt-pct">{pct[1]}<sup>%</sup></div><div className="tkt-title">{rest || 'afsláttur'}</div></div> : <div className="tkt-title big">{p.title}</div>}
        {p.body && <div className="tkt-body">{p.body}</div>}
      </div>
      {(p.code || href) && (
        <div className="tkt-stub">
          {p.code && (
            <button type="button" className="tkt-code" onClick={() => copy()} aria-label={`Afrita afsláttarkóðann ${p.code}`}>
              <span><small>Kóði</small>{p.code}</span><em>{copied ? 'Afritað ✓' : 'Afrita'}</em>
            </button>
          )}
          {href && (
            <a className="tkt-go" href={href} target="_blank" rel="noreferrer"
              onClick={() => { copy(true); if (!preview) api.promoEvent(p.id, 'click').catch(() => undefined) }}>
              Versla hjá {p.partner}
            </a>
          )}
        </div>
      )}
    </section>
  )
}
