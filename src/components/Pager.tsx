import { Icon } from './Icon'

export const PAGE = 25

/** Fyrri / Næstu undir löngum listum */
export default function Pager({ page, total, onPage }: { page: number; total: number; onPage: (n: number) => void }) {
  const pages = Math.ceil(total / PAGE)
  if (pages < 2) return null
  return (
    <div className="row" style={{ justifyContent: 'space-between', marginTop: 14 }}>
      <button className="btn btn-ghost btn-sm" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="Fyrri 25"><Icon name="back" size={18} />Fyrri</button>
      <span className="muted" style={{ fontSize: 14 }}>{page * PAGE + 1}–{Math.min(total, (page + 1) * PAGE)} af {total}</span>
      <button className="btn btn-ghost btn-sm" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} aria-label="Næstu 25">Næstu<Icon name="next" size={18} /></button>
    </div>
  )
}
