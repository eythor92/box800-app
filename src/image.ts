/** Opnar mynd úr síma eða tölvu, líka HEIC (iPhone) sem Chrome og Windows kunna ekki að lesa */
function decode(b: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(b)
  return new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('x')); i.src = url })
    .finally(() => setTimeout(() => URL.revokeObjectURL(url), 60_000))
}

async function isHeic(f: File) {
  const s = String.fromCharCode(...new Uint8Array(await f.slice(4, 12).arrayBuffer()))
  return /^ftyp(hei|hev|mif1|msf1)/.test(s)
}

const isRaw = (f: File) => /\.(dng|cr2|cr3|nef|nrw|arw|sr2|raf|orf|rw2|pef|srw)$/i.test(f.name)

/** RAW úr myndavél: tekur stærstu tilbúnu JPG-myndina sem myndavélin geymir inni í skránni */
async function rawPreview(f: File): Promise<HTMLImageElement | null> {
  const d = new Uint8Array(await f.arrayBuffer())
  const at: number[] = []
  for (let i = d.indexOf(0xff); i >= 0 && i < d.length - 3; i = d.indexOf(0xff, i + 1))
    if (d[i + 1] === 0xd8 && d[i + 2] === 0xff && d[i + 3] >= 0xc0 && d[i + 3] !== 0xff) at.push(i)
  let best: HTMLImageElement | null = null, from = 0
  for (const o of at.slice(0, 40)) {
    const i = await decode(f.slice(o, f.size, 'image/jpeg')).catch(() => null)
    if (i && i.naturalWidth * i.naturalHeight > (best ? best.naturalWidth * best.naturalHeight : 0)) { best = i; from = o }
  }
  if (!best) return null
  // Snúningurinn er skráður í RAW-skrána sjálfa nema JPG-myndin hafi sinn eigin
  const own = String.fromCharCode(...d.subarray(from, from + 64)).includes('Exif')
  const turn = own ? 0 : ({ 3: 180, 6: 90, 8: 270 } as Record<number, number>)[orientation(d)] ?? 0
  return turn ? rotate(best, turn) : best
}

/** Snúningsmerkið (274) úr fyrsta TIFF-haus skrárinnar */
function orientation(d: Uint8Array): number {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), end = Math.min(d.length - 8, 4096)
  for (let b = 0; b < end; b++) {
    const le = d[b] === 0x49 && d[b + 1] === 0x49, be = d[b] === 0x4d && d[b + 1] === 0x4d
    if (!le && !be) continue
    if (v.getUint16(b + 2, le) !== 42 && b > 0) continue
    try {
      const ifd = b + v.getUint32(b + 4, le), n = v.getUint16(ifd, le)
      for (let k = 0; k < n; k++) if (v.getUint16(ifd + 2 + k * 12, le) === 274) return v.getUint16(ifd + 10 + k * 12, le)
    } catch { /* ekki TIFF-haus */ }
  }
  return 1
}

/** Snýr mynd um 90, 180 eða 270 gráður (mest 2400 px, nóg fyrir prófílmynd) */
export async function rotate(img: HTMLImageElement, deg: number): Promise<HTMLImageElement> {
  const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k)
  const c = document.createElement('canvas'), side = deg % 180 !== 0
  c.width = side ? h : w; c.height = side ? w : h
  const g = c.getContext('2d')!
  g.translate(c.width / 2, c.height / 2); g.rotate((deg * Math.PI) / 180); g.drawImage(img, -w / 2, -h / 2, w, h)
  return decode(await toBlob(c, 'image/jpeg', 0.95))
}

export const looksLikeImage = (f: File) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|hei[cf]|tiff?)$/i.test(f.name) || isRaw(f)

export async function openImage(f: File): Promise<HTMLImageElement> {
  try { return await decode(f) } catch { /* reynum HEIC */ }
  if (!(await isHeic(f))) {
    const r = await rawPreview(f)
    if (r) return r
    throw new Error('Ekki er hægt að opna þessa skrá. Veldu JPG, PNG eða HEIC.')
  }
  let mod: typeof import('heic-to')
  try { mod = await import('heic-to') } catch { throw new Error('Náði ekki sambandi. Reyndu aftur.') }
  try { return await decode(await mod.heicTo({ blob: f, type: 'image/jpeg', quality: 0.92 })) }
  catch { throw new Error('Gat ekki lesið myndina. Prófaðu aðra mynd eða skjáskot af henni.') }
}

export function toBlob(c: HTMLCanvasElement, type: string, q?: number): Promise<Blob> {
  return new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error('Gat ekki unnið myndina'))), type, q))
}
