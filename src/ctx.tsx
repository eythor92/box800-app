import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { Api, Profile } from './api'

interface Ctx {
  api: Api
  me: Profile
  tick: number          // hækkar þegar gögn breytast (rauntími)
  refresh: () => void
  toast: (msg: string) => void
  reloadMe?: () => void
  /** false = engin virk áskrift: sér aðeins forsíðu og prófíl */
  access?: boolean
}
export const AppCtx = createContext<Ctx>(null as never)
export const useApp = () => useContext(AppCtx)

/** Óbreytt gögn halda sömu tilvísun, svo form sem verið er að fylla út núllstillast ekki við sjálfvirka uppfærslu */
const same = (a: unknown, b: unknown) => a !== undefined && JSON.stringify(a) === JSON.stringify(b)

/** Síðustu gögn í minni, svo síður birtist strax þegar flakkað er á milli. Bundið við notandann og hverfur þegar appinu er lokað. */
const seen = new Map<string, unknown>()

/** Sækir gögn og endurhleður þegar eitthvað breytist. Með `cache` birtast síðustu gögn strax á meðan ný eru sótt. */
export function useData<T>(load: (api: Api) => Promise<T>, deps: unknown[] = [], cache?: string): { data: T | undefined; error: string | null; loading: boolean; reload: () => void } {
  const { api, tick, me } = useApp()
  const key = cache ? [me?.id, cache, ...deps].join('|') : ''
  const [data, setData] = useState<T | undefined>(() => (key ? seen.get(key) as T | undefined : undefined))
  const [got, setGot] = useState<string | null>(null) // lykill gagnanna sem eru komin
  const [error, setError] = useState<string | null>(null)
  const [n, setN] = useState(0)
  const ref = useRef(load); ref.current = load
  useEffect(() => {
    let live = true
    if (key && seen.has(key)) { setData((old) => (same(old, seen.get(key)) ? old : seen.get(key) as T)); setGot(key) }
    ref.current(api).then((d) => { if (key) seen.set(key, d); if (live) { setData((old) => (same(old, d) ? old : d)); setGot(key); setError(null) } }, (e) => live && setError(String(e?.message ?? e)))
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, tick, n, ...deps])
  return { data, error, loading: got !== key && !error, reload: useCallback(() => setN((x) => x + 1), []) }
}

export function useToast() {
  const [msg, setMsg] = useState('')
  const t = useRef<number>()
  const toast = useCallback((m: string) => {
    setMsg(m); clearTimeout(t.current); t.current = window.setTimeout(() => setMsg(''), 2600)
  }, [])
  return { msg, toast }
}
