import { useEffect, useRef, useState } from 'react'
import { lineMarks, withMarks } from '../util'

type Mark = { b: boolean; i: boolean }
type State = { text: string; marks: Mark[] }
const PLAIN: Mark = { b: false, i: false }

function parse(value: string): State {
  const ls = value.split('\n').map(lineMarks)
  return { text: ls.map((l) => l.t).join('\n'), marks: ls.map((l) => ({ b: l.b, i: l.i })) }
}
function format(s: State): string {
  const out = s.text.split('\n').map((t, n) => (t.trim() ? withMarks(t, s.marks[n]?.b ?? false, s.marks[n]?.i ?? false) : ''))
  while (out.length && out[out.length - 1] === '') out.pop() // tómar línur aftast teljast ekki með
  return out.join('\n')
}
/** Færir sniðið með línunum þegar textinn breytist: óbreyttar línur halda sínu, nýjar byrja venjulegar */
function carry(prev: State, text: string): Mark[] {
  if (!text) return [PLAIN]
  const a = prev.text.split('\n'), b = text.split('\n')
  let p = 0; while (p < a.length && p < b.length && a[p] === b[p]) p++
  let s = 0; while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++
  const midA = a.length - p - s, split = midA === 1 && b.slice(p, b.length - s).join('') === a[p]
  return b.map((t, n) => {
    if (n < p) return prev.marks[n] ?? PLAIN
    if (n >= b.length - s) return prev.marks[n - b.length + a.length] ?? PLAIN
    if (n - p < midA) return prev.marks[n] ?? PLAIN
    return split && t ? prev.marks[p] ?? PLAIN : PLAIN
  })
}

/** iPhone bætir 3px við hvora hlið í textareitum; mælt einu sinni svo textinn og bendillinn standist á */
let extra: number | null = null
function textareaInset(): number {
  if (extra !== null) return extra
  const css = 'position:absolute;visibility:hidden;left:0;top:0;padding:0;border:0;margin:0;font:16px/20px monospace;white-space:pre-wrap;'
  const sp = document.createElement('span'); sp.style.cssText = css; sp.textContent = 'mmmm mmmm'
  document.body.appendChild(sp)
  const ta = document.createElement('textarea'); ta.rows = 1; ta.value = 'mmmm mmmm'
  ta.style.cssText = css + `height:20px;min-height:0;overflow:hidden;width:${Math.ceil(sp.getBoundingClientRect().width) + 2}px`
  document.body.appendChild(ta)
  extra = ta.scrollHeight > 30 ? 3 : 0
  sp.remove(); ta.remove()
  return extra
}

/**
 * Textareitur þar sem hver lína getur verið feitletruð og/eða skáletruð.
 * Innslátturinn er venjulegur <textarea>, svo síminn sér alfarið um stafi, línur, leiðréttingar og límingu.
 * Undir honum er sami textinn teiknaður með sniði. Vistast sem *lína* og _lína_.
 */
export default function LineEditor({ id, label, value, onChange, placeholder }: {
  id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [s, setS] = useState<State>(() => parse(value))
  const last = useRef(value)
  const [cur, setCur] = useState(0)
  const [inset] = useState(textareaInset)

  // Gildið breyttist utan frá (önnur æfing opnuð, endurnýtt o.s.frv.)
  useEffect(() => { if (value !== last.current) { last.current = value; setS(parse(value)) } }, [value])

  function apply(n: State) {
    setS(n)
    const v = format(n)
    if (v !== last.current) { last.current = v; onChange(v) }
  }
  const lineAt = (pos: number, text = s.text) => text.slice(0, pos).split('\n').length - 1

  function toggle(k: 'b' | 'i') {
    const el = ref.current; if (!el) return
    const from = lineAt(el.selectionStart), to = lineAt(el.selectionEnd), ls = s.text.split('\n')
    let pick = Array.from({ length: to - from + 1 }, (_, n) => from + n)
    const full = pick.filter((n) => ls[n].trim())
    if (full.length) pick = full
    const on = !pick.every((n) => s.marks[n]?.[k])
    apply({ text: s.text, marks: ls.map((_, n) => ({ ...(s.marks[n] ?? PLAIN), ...(pick.includes(n) ? { [k]: on } : {}) })) })
    el.focus()
  }

  const m = s.marks[cur] ?? PLAIN
  const tool = (k: 'b' | 'i', name: string, style: React.CSSProperties) => (
    <button type="button" className={'btn btn-ghost btn-sm' + (m[k] ? ' le-on' : '')} aria-pressed={m[k]} style={{ width: 44, fontSize: 17, textTransform: 'none', ...style }}
      title={`${name} línu (⌘/Ctrl+${k.toUpperCase()})`} aria-label={`${name} línu`} onMouseDown={(e) => e.preventDefault()} onClick={() => toggle(k)}>{k.toUpperCase()}</button>
  )

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginTop: 12, marginBottom: 6 }}>
        <label className="label" htmlFor={id}>{label}</label>
        <div className="row" style={{ gap: 6 }}>
          {tool('b', 'Feitletra', { fontWeight: 900 })}
          {tool('i', 'Skáletra', { fontWeight: 600, fontStyle: 'italic', fontFamily: 'Georgia, serif' })}
        </div>
      </div>
      <div className="le">
        <div className="le-view" aria-hidden="true" style={{ paddingLeft: 12 + inset, paddingRight: 12 + inset }}>
          {s.text === '' && <div className="le-ph">{placeholder}</div>}
          {s.text !== '' && s.text.split('\n').map((t, n) => (
            <div key={n} className={(s.marks[n]?.b ? 'b ' : '') + (s.marks[n]?.i ? 'i' : '')}>{t || '\u200b'}</div>
          ))}
        </div>
        <textarea id={id} ref={ref} className="le-in" value={s.text} aria-label={label} spellCheck={false}
          onChange={(e) => { const t = e.target.value; apply({ text: t, marks: carry(s, t) }); setCur(lineAt(e.target.selectionStart, t)) }}
          onSelect={(e) => setCur(lineAt(e.currentTarget.selectionStart))}
          onKeyDown={(e) => { const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && (k === 'b' || k === 'i')) { e.preventDefault(); toggle(k) } }}
        />
      </div>
    </>
  )
}
