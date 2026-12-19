import { useEffect, useRef } from 'react'
import { lineMarks, withMarks } from '../util'

/**
 * Textareitur þar sem hver lína getur verið feitletruð og/eða skáletruð.
 * Línan sést strax feitletruð (engar stjörnur), en vistast áfram sem *lína* og _lína_
 * svo iðkendur, stöðvarskjár og eldri æfingar virka eins.
 */
export default function LineEditor({ id, label, value, onChange, placeholder }: {
  id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef<string | null>(null)

  // Teikna línurnar þegar gildið breytist utan frá (opnað, endurnýtt o.s.frv.)
  useEffect(() => {
    const el = ref.current
    if (!el || value === last.current) return
    el.replaceChildren(...(value || '').split('\n').map((ln) => {
      const m = lineMarks(ln), d = document.createElement('div')
      if (m.b) d.classList.add('b')
      if (m.i) d.classList.add('i')
      if (m.t) d.textContent = m.t; else d.appendChild(document.createElement('br'))
      return d
    }))
    last.current = value
    el.classList.toggle('empty', !value)
  }, [value])

  /** Línurnar eins og þær eru í reitnum núna */
  function lines(): HTMLElement[] {
    const el = ref.current!
    // Texti beint í reitnum (t.d. fyrsta lína í tómum reit) fer í sína eigin línu
    for (const n of [...el.childNodes]) {
      if (n.nodeType === 3 || (n.nodeType === 1 && !['DIV', 'P'].includes((n as HTMLElement).tagName))) {
        const d = document.createElement('div'); el.insertBefore(d, n); d.appendChild(n)
      }
    }
    return [...el.children] as HTMLElement[]
  }

  function emit() {
    const el = ref.current!
    const out = lines().map((d) => {
      const t = (d.innerText ?? d.textContent ?? '').replace(/\n+$/, '').replace(/\n/g, ' ')
      const b = d.classList.contains('b') || !!d.querySelector('b,strong')
      const i = d.classList.contains('i') || !!d.querySelector('i,em')
      return t.trim() ? withMarks(t, b, i) : ''
    })
    // Tómar línur aftast teljast ekki með
    while (out.length && out[out.length - 1] === '') out.pop()
    const v = out.join('\n')
    last.current = v
    el.classList.toggle('empty', !v)
    if (v !== value) onChange(v)
  }

  function toggle(mark: 'b' | 'i') {
    const el = ref.current!
    el.focus()
    const all = lines()
    const sel = window.getSelection()
    let picked: HTMLElement[] = []
    if (sel && sel.rangeCount && el.contains(sel.anchorNode)) {
      const r = sel.getRangeAt(0)
      picked = all.filter((d) => r.intersectsNode(d))
    }
    if (!picked.length) picked = all.slice(-1)
    picked = picked.filter((d) => d.textContent?.trim())
    if (!picked.length) {
      // Tóm lína: næsta lína sem er skrifuð fær sniðið
      const d = all.find((x) => sel && x.contains(sel.anchorNode)) ?? all[all.length - 1]
      d?.classList.toggle(mark)
      return
    }
    const on = !picked.every((d) => d.classList.contains(mark))
    picked.forEach((d) => d.classList.toggle(mark, on))
    emit()
  }

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginTop: 12, marginBottom: 6 }}>
        <label className="label" htmlFor={id} onClick={() => ref.current?.focus()}>{label}</label>
        <div className="row" style={{ gap: 6 }}>
          <button type="button" className="btn btn-ghost btn-sm" style={{ width: 40, fontWeight: 900, fontSize: 17, textTransform: 'none' }} title="Feitletra línu (⌘/Ctrl+B)" aria-label="Feitletra línu" onMouseDown={(e) => e.preventDefault()} onClick={() => toggle('b')}>B</button>
          <button type="button" className="btn btn-ghost btn-sm" style={{ width: 40, fontWeight: 600, fontSize: 17, fontStyle: 'italic', fontFamily: 'Georgia, serif', textTransform: 'none' }} title="Skáletra línu (⌘/Ctrl+I)" aria-label="Skáletra línu" onMouseDown={(e) => e.preventDefault()} onClick={() => toggle('i')}>I</button>
        </div>
      </div>
      <div id={id} ref={ref} className="textarea line-ed empty" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={label}
        data-placeholder={placeholder} spellCheck
        onInput={(e) => {
          // Ný lína (Enter) byrjar alltaf venjuleg, erfir ekki feitletrun/skáletrun
          if ((e.nativeEvent as InputEvent).inputType === 'insertParagraph') {
            const n = window.getSelection()?.anchorNode
            const d = (n && (n.nodeType === 1 ? n as HTMLElement : n.parentElement))?.closest('.line-ed > div') as HTMLElement | null
            if (d && !d.textContent?.trim()) d.classList.remove('b', 'i')
          }
          emit()
        }}
        onBlur={emit}
        onKeyDown={(e) => {
          const k = e.key.toLowerCase()
          if ((e.ctrlKey || e.metaKey) && (k === 'b' || k === 'i')) { e.preventDefault(); toggle(k) }
          if ((e.ctrlKey || e.metaKey) && k === 'u') e.preventDefault()
        }}
        onPaste={(e) => {
          // Aðeins texti; hver lína af því sem er límt verður sín lína
          e.preventDefault()
          const t = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n')
          t.split('\n').forEach((ln, n) => {
            if (n) document.execCommand('insertParagraph')
            if (ln) document.execCommand('insertText', false, ln)
          })
        }}
        onDrop={(e) => e.preventDefault()}
      />
    </>
  )
}
