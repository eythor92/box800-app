// Ísland er alltaf á UTC, en við tilgreinum tímabeltið svo símar erlendis sýni rétt
const TZ = 'Atlantic/Reykjavik'

export const DAYS_SHORT = ['Mán', 'Þri', 'Mið', 'Fim', 'Fös', 'Lau', 'Sun']
export const DAYS_LONG = ['mánudagur', 'þriðjudagur', 'miðvikudagur', 'fimmtudagur', 'föstudagur', 'laugardagur', 'sunnudagur']
export const MONTHS = ['jan.', 'feb.', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'sept.', 'okt.', 'nóv.', 'des.']

/** Dagsetning á Íslandi sem 'YYYY-MM-DD' */
export function dayKey(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}
export function parseDay(key: string): Date { return new Date(key.slice(0, 10) + 'T12:00:00Z') }
export function addDays(key: string, n: number): string {
  const d = parseDay(key); d.setUTCDate(d.getUTCDate() + n); return dayKey(d)
}
/** 0 = mánudagur */
export function weekdayIdx(key: string): number { return (parseDay(key).getUTCDay() + 6) % 7 }
export function mondayOf(key: string): string { return addDays(key, -weekdayIdx(key)) }
export function today(): string { return dayKey(new Date()) }
export function dayStart(key: string): Date { return new Date(key + 'T00:00:00Z') }

/** Hvenær opna bókanir í tíma (sama regla og booking_opens_at í gagnagrunninum) */
export function bookingOpensAt(startsAt: string, s: { open_mode: string; open_days: number; open_time: string; open_minutes: number }): Date {
  if (s.open_mode === 'fixed') return new Date(addDays(dayKey(new Date(startsAt)), -s.open_days) + 'T' + s.open_time.slice(0, 5) + ':00Z')
  return new Date(+new Date(startsAt) - s.open_minutes * 60000)
}
export function hhmm(iso: string): string {
  return new Intl.DateTimeFormat('is-IS', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso))
}
export function shortTime(iso: string): string { const t = hhmm(iso); return t.startsWith('0') ? t.slice(1) : t }
export function minutesBetween(a: string, b: string): number { return Math.round((+new Date(b) - +new Date(a)) / 60000) }

export function dayLabel(key: string, long = false): string {
  const d = parseDay(key)
  const w = weekdayIdx(key)
  return (long ? DAYS_LONG[w] : DAYS_SHORT[w].toLowerCase() + '.') + ' ' + d.getUTCDate() + '. ' + MONTHS[d.getUTCMonth()]
}
/** „29. des. 2027“ – fyrir lokadaga, þar sem ártalið skiptir máli */
export function dateYear(key: string): string {
  const d = parseDay(key)
  return d.getUTCDate() + '. ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear()
}
export function relDay(iso: string): string {
  const k = dayKey(new Date(iso)), t = today()
  if (k === t) return 'Í dag'
  if (k === addDays(t, 1)) return 'Á morgun'
  if (k === addDays(t, -1)) return 'Í gær'
  const s = dayLabel(k)
  return s.charAt(0).toUpperCase() + s.slice(1)
}
export function whenText(iso: string): string { return relDay(iso) + ' kl. ' + shortTime(iso) }

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).map((x) => x[0]).join('').slice(0, 2).toUpperCase() || '?'
}
export function cap1(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1) }

/** Orðmynd eftir kyni: kyn(me.gender, 'skráð', 'skráður') → „skráð(ur)“ ef kyn er óþekkt */
export function kyn(g: string | null | undefined, kvk: string, kk: string, hlut?: string): string {
  if (g === 'kona') return kvk
  if (g === 'karl') return kk
  return hlut ?? (kk.startsWith(kvk) ? `${kvk}(${kk.slice(kvk.length)})` : `${kvk}/${kk}`)
}
export const isOffline = (m: string) => /failed to fetch|load failed|networkerror|network request failed|fetch failed/i.test(m) && !/import|module/i.test(m)
export const isStaleBuild = (m: string) => /dynamically imported module|importing a module|module script/i.test(m)
export function errMsg(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e)
  return isOffline(m) ? 'Ekkert netsamband. Athugaðu tenginguna og reyndu aftur.' : m
}
/** Villur úr innskráningarkerfinu á íslensku */
export function authMsg(m: string): string {
  if (isOffline(m)) return errMsg(m)
  if (/invalid login credentials/i.test(m)) return 'Rangt netfang eða lykilorð'
  if (/not confirmed/i.test(m)) return 'Þú átt eftir að staðfesta netfangið. Smelltu á hlekkinn í póstinum frá BOX800 (kíktu líka í ruslpóst).'
  if (/rate limit|security purposes|too many/i.test(m)) return 'Of margar tilraunir í einu. Bíddu í smástund og reyndu aftur.'
  if (/already registered/i.test(m)) return 'Þetta netfang er þegar með aðgang. Skráðu þig inn, eða veldu „Gleymt lykilorð?“.'
  if (/password/i.test(m)) return 'Lykilorðið er ekki nógu sterkt. Prófaðu lengra lykilorð með bókstöfum og tölum.'
  if (/invalid.*email|email.*invalid|validate email/i.test(m)) return 'Netfangið er ekki rétt skrifað'
  return m
}

/** *Feitletrað* → { text, bold } */
/** Ein lína: *feitletrað*, _skáletrað_, *_bæði_* */
export function lineMarks(x: string): { t: string; b: boolean; i: boolean } {
  let s = x.trim(), b = false, i = false
  for (let k = 0; k < 2; k++) {
    if (!b && s.length > 1 && s.startsWith('*') && s.endsWith('*')) { b = true; s = s.slice(1, -1).trim() }
    else if (!i && s.length > 1 && s.startsWith('_') && s.endsWith('_')) { i = true; s = s.slice(1, -1).trim() }
  }
  return { t: b || i ? s : x, b, i }
}
export function withMarks(t: string, b: boolean, i: boolean): string {
  const s = t.trim(); if (!s) return t
  return (b ? '*' : '') + (i ? '_' : '') + s + (i ? '_' : '') + (b ? '*' : '')
}
export function parseLines(body = ''): { t: string; b: boolean; i: boolean }[] {
  return body.split('\n').map(lineMarks)
}

/** Meðaltal á viku til að ná markmiði ársins. Þegar það næst ekki fyrir áramót er miðað við heilt næsta ár. */
export function paceText(goal: number, done: number): string {
  if (done >= goal) return 'Markmiðinu er náð 🎉'
  const t = new Date(today() + 'T00:00:00Z')
  const weeks = Math.max(1, (Date.UTC(t.getUTCFullYear() + 1, 0, 1) - t.getTime()) / 6048e5)
  const num = (n: number) => { const r = Math.round(n * 10) / 10; return r < 1 ? 'innan við 1' : String(r).replace('.', ',') }
  const per = (goal - done) / weeks
  return per > 7 ? `Meðaltal á nýju ári: ${num(goal / 52)} á viku` : `Meðaltal til að ná markmiði: ${num(per)} á viku`
}
