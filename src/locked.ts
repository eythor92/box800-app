import { useMemo } from 'react'
import { useData } from './ctx'

/** Námskeið sem innskráður notandi getur ekki bókað (vantar áskrift á þau). Tímarnir sjást samt á tímatöflunni. */
export function useLocked(): Set<number> {
  const { data: all } = useData((a) => a.programs(), [], 'programs')
  const { data: mine } = useData((a) => a.myPrograms(), [], 'mine')
  return useMemo(() => {
    if (!all || !mine) return new Set<number>()
    const ok = new Set(mine.map((p) => p.id))
    return new Set(all.filter((p) => p.members_only && !ok.has(p.id)).map((p) => p.id))
  }, [all, mine])
}
