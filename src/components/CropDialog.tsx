import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { rotate, toBlob } from '../image'

interface View { z: number; x: number; y: number }   // stækkun, og miðja hringsins sem hlutfall af myndinni
const MAX = 5

/** Skera mynd í hring: draga til að færa, klípa, skrolla eða nota sleðann til að stækka */
export default function CropDialog({ img: first, size = 480, onDone, onClose }: { img: HTMLImageElement; size?: number; onDone: (b: Blob) => void; onClose: () => void }) {
  const [img, setImg] = useState(first)
  const W = img.naturalWidth, H = img.naturalHeight, S = Math.min(W, H)
  const canvas = useRef<HTMLCanvasElement>(null)
  // Andlitið er oftast ofarlega á standandi mynd
  const [v, setV] = useState<View>(() => fit({ z: 1, x: 0.5, y: H > W ? 0.4 : 0.5 }))
  const [busy, setBusy] = useState(false)
  const pts = useRef(new Map<number, { x: number; y: number }>())

  function fit(n: View): View {
    const z = Math.min(MAX, Math.max(1, n.z)), hx = S / z / 2 / W, hy = S / z / 2 / H
    return { z, x: Math.min(1 - hx, Math.max(hx, n.x)), y: Math.min(1 - hy, Math.max(hy, n.y)) }
  }
  function draw(c: HTMLCanvasElement, px: number) {
    if (c.width !== px) { c.width = px; c.height = px }
    const g = c.getContext('2d')!, s = S / v.z
    g.imageSmoothingQuality = 'high'
    g.fillStyle = '#fff'; g.fillRect(0, 0, px, px)
    g.drawImage(img, v.x * W - s / 2, v.y * H - s / 2, s, s, 0, 0, px, px)
  }
  useEffect(() => { if (canvas.current) draw(canvas.current, 640) })  
  useEffect(() => {
    const c = canvas.current!
    const wheel = (e: WheelEvent) => { e.preventDefault(); setV((o) => fit({ ...o, z: o.z * Math.exp(-e.deltaY * 0.002) })) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    c.addEventListener('wheel', wheel, { passive: false }); window.addEventListener('keydown', esc)
    return () => { c.removeEventListener('wheel', wheel); window.removeEventListener('keydown', esc) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function move(e: React.PointerEvent) {
    const m = pts.current, old = m.get(e.pointerId)
    if (!old) return
    const now = { x: e.clientX, y: e.clientY }, other = [...m].find(([id]) => id !== e.pointerId)?.[1]
    m.set(e.pointerId, now)
    const box = canvas.current!.getBoundingClientRect().width, share = other ? 0.5 : 1
    const grow = other ? Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(old.x - other.x, old.y - other.y)) : 1
    setV((o) => { const s = S / o.z / box; return fit({ z: o.z * grow, x: o.x - ((now.x - old.x) * share * s) / W, y: o.y - ((now.y - old.y) * share * s) / H }) })
  }
  const up = (e: React.PointerEvent) => { pts.current.delete(e.pointerId) }

  async function turn() {
    setBusy(true)
    try { setImg(await rotate(img, 90)); setV({ z: 1, x: 0.5, y: 0.5 }) } finally { setBusy(false) }
  }
  async function done() {
    setBusy(true)
    const c = document.createElement('canvas'); draw(c, size)
    onDone(await toBlob(c, 'image/jpeg', 0.88))
  }

  return createPortal(
    <>
      <button className="modal-back" aria-label="Loka" onClick={onClose} />
      <div className="modal crop" role="dialog" aria-label="Stilla mynd">
        <h2>Stilltu myndina</h2>
        <div className="crop-box">
          <canvas ref={canvas} onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* má sleppa */ } pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }) }}
            onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        </div>
        <label className="crop-zoom"><span>Stækka</span>
          <input type="range" min={1} max={MAX} step={0.01} value={v.z} onChange={(e) => setV((o) => fit({ ...o, z: +e.target.value }))} /></label>
        <button type="button" className="link crop-turn" onClick={turn} disabled={busy}>Snúa mynd</button>
        <div className="crop-act">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Hætta við</button>
          <button type="button" className="btn btn-primary" onClick={done} disabled={busy}>Vista mynd</button>
        </div>
      </div>
    </>, document.body)
}
