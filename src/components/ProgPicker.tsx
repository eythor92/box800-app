import { Icon } from './Icon'

/** Fellilisti fyrir námskeið, með örvum fyrir fyrri og næstu viku */
export default function ProgPicker({ value, options, all, onChange, onWeek }: {
  value: number | null; options: { id: number; name: string; color?: string | null }[]; all?: string
  onChange: (id: number | null) => void; onWeek: (dir: -1 | 1) => void
}) {
  const cur = options.find((o) => o.id === value)
  return (
    <div className="pp">
      <button className="icon-btn" aria-label="Fyrri vika" onClick={() => onWeek(-1)}><Icon name="back" /></button>
      <div className="pp-pill">
        {cur?.color && <span className="dot" style={{ background: cur.color }} />}
        <span className="ellipsis">{cur?.name ?? all ?? 'Námskeið'}</span>
        <Icon name="down" size={18} />
        <select aria-label="Námskeið" value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
          {all && <option value="">{all}</option>}
          {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </div>
      <button className="icon-btn" aria-label="Næsta vika" onClick={() => onWeek(1)}><Icon name="next" /></button>
    </div>
  )
}
