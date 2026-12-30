/**
 * Sækir nýja útgáfu af appinu sjálfkrafa.
 * Leitað er við opnun, þegar appið kemur aftur í forgrunn og á hálftíma fresti (stöðvarskjárinn).
 * Appið hleður sér aldrei upp á nýtt á meðan verið er að skrifa eða gluggi er opinn.
 */
export function installUpdates() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return
  const sw = navigator.serviceWorker
  let hadController = !!sw.controller
  let pending = false
  let touched = false // eitthvað slegið inn á þessari síðu
  let lastUse = 0
  let shownAt = Date.now()

  const busy = () => touched || !!document.querySelector('[data-dirty], [role="dialog"]')
  const apply = () => { if (pending && !busy()) { pending = false; location.reload() } }
  const fresh = () => lastUse < shownAt && Date.now() - shownAt < 15000 // nýopnað og ekkert verið ýtt á

  document.addEventListener('input', () => { touched = true }, true)
  document.addEventListener('pointerdown', () => { lastUse = Date.now() }, true)
  window.addEventListener('hashchange', () => { touched = false; setTimeout(apply, 0) })

  sw.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return } // fyrsta uppsetning
    pending = true
    if (fresh()) apply()
  })
  setInterval(() => { if (Date.now() - lastUse > 60000) apply() }, 10000)

  sw.register('./sw.js', { scope: './', updateViaCache: 'none' }).then((reg) => {
    const check = () => { if (navigator.onLine) reg.update().catch(() => undefined) }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return
      shownAt = Date.now()
      apply(); check()
    })
    setInterval(check, 30 * 60000)
    // Dregið niður: notandinn er að biðja um það nýjasta, svo ný útgáfa má koma strax
    window.addEventListener('box800-pull', () => { shownAt = Date.now(); lastUse = 0; apply(); check() })
  }).catch(() => undefined)
}
