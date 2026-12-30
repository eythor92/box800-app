/** Fæðingardagur sem dd.mm.áááá. Punktarnir koma sjálfkrafa. */
export function maskBirth(raw: string): string {
  const iso = raw.match(/^(\d{4})-(\d\d)-(\d\d)$/) // sjálfvirk útfylling símans
  if (iso) return `${iso[3]}.${iso[2]}.${iso[1]}`
  const s = raw.replace(/^(\d)[./-]/, '0$1.').replace(/^(\d\d)[./-](\d)[./-]/, '$1.0$2.')
  const d = s.replace(/\D/g, '').slice(0, 8)
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('.')
}
/** „05.03.1990“ → „1990-03-05“, eða null ef dagsetningin er ekki til */
export function birthToIso(v: string): string | null {
  const m = v.match(/^(\d\d)\.(\d\d)\.(\d{4})$/)
  if (!m) return null
  const iso = `${m[3]}-${m[2]}-${m[1]}`
  const t = new Date(iso + 'T00:00:00Z')
  return !isNaN(+t) && t.toISOString().slice(0, 10) === iso && +m[3] >= 1900 && t < new Date() ? iso : null
}
export const isoToBirth = (iso?: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '')

export default function BirthInput({ value, onChange, required }: { value: string; onChange: (v: string) => void; required?: boolean }) {
  return <input className="input" inputMode="numeric" autoComplete="bday" placeholder="dd.mm.áááá" value={value} onChange={(e) => onChange(maskBirth(e.target.value))} required={required} />
}
