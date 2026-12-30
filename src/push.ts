import type { Api } from './api'

/** Staða tilkynninga í þessu tæki */
export type PushState = 'on' | 'off' | 'denied' | 'install' | 'none'

const FLAG = 'box800-push'
const flag = (v?: 'on' | 'off') => { try { if (v) localStorage.setItem(FLAG, v); return localStorage.getItem(FLAG) } catch { return null } }
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

const b64 = (b: ArrayBuffer | null) => btoa(String.fromCharCode(...new Uint8Array(b ?? new ArrayBuffer(0)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
// „ready“ kemur aldrei ef service worker er ekki til, svo við bíðum ekki endalaust
const sw = () => Promise.race([navigator.serviceWorker.ready, new Promise<never>((_, bad) => setTimeout(() => bad(new Error('Appið er ekki tilbúið. Prófaðu aftur eftir smástund.')), 8000))])

export async function pushState(): Promise<PushState> {
  if (!supported()) return isIos() && !standalone() ? 'install' : 'none'
  if (Notification.permission === 'denied') return 'denied'
  if (Notification.permission !== 'granted') return 'off'
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ? 'on' : 'off'
}

async function subscribe(api: Api, key: string): Promise<string> {
  const reg = await sw()
  let sub = await reg.pushManager.getSubscription()
  // Skráð með eldri lykli: byrja upp á nýtt
  if (sub?.options.applicationServerKey && b64(sub.options.applicationServerKey) !== key) { await sub.unsubscribe(); sub = null }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64(key) })
  await api.savePushSub(sub.endpoint, b64(sub.getKey('p256dh')), b64(sub.getKey('auth')))
  flag('on')
  return sub.endpoint
}

/** Kallað beint úr smelli: iPhone leyfir annars ekki að spyrja um leyfi */
export async function enablePush(api: Api, key: string): Promise<void> {
  const ok = await Notification.requestPermission()
  if (ok !== 'granted') throw new Error(ok === 'denied' ? 'Síminn leyfir ekki tilkynningar. Kveiktu á þeim fyrir BOX800 í stillingum símans.' : 'Ekki var kveikt á tilkynningum')
  await api.pushTest(await subscribe(api, key))
}

export async function disablePush(api: Api): Promise<void> {
  flag('off')
  const reg = await navigator.serviceWorker?.getRegistration()
  const sub = await reg?.pushManager?.getSubscription()
  if (!sub) return
  await api.deletePushSub(sub.endpoint).catch(() => undefined)
  await sub.unsubscribe().catch(() => undefined)
}

/** Útskráning: tækið hættir að fá tilkynningar þess sem var inni, en kviknar aftur við næstu innskráningu */
export async function signOut(api: Api): Promise<void> {
  try {
    const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription()
    if (sub) await Promise.race([api.deletePushSub(sub.endpoint), new Promise((r) => setTimeout(r, 2500))])
  } catch { /* útskráning gengur fyrir */ }
  await api.signOut()
}

/** Við opnun: halda skráningunni við ef kveikt var á henni áður */
export async function syncPush(api: Api): Promise<void> {
  if (api.demo || !supported() || Notification.permission !== 'granted' || flag() !== 'on') return
  const key = await api.pushKey()
  if (key) await subscribe(api, key)
}

/** Eigandi kveikir á kerfinu í fyrsta sinn: undirskriftarlykillinn verður til hér og fer beint í gagnagrunninn */
export async function setupPush(api: Api): Promise<void> {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  await api.pushSetup(b64(await crypto.subtle.exportKey('raw', kp.publicKey)), await crypto.subtle.exportKey('jwk', kp.privateKey))
}

/** Smellt á tilkynningu á meðan appið er opið: fara á rétta síðu */
export function installPushClicks() {
  navigator.serviceWorker?.addEventListener('message', (e) => {
    const to = (e.data as { box800Go?: string })?.box800Go
    if (typeof to === 'string' && to.startsWith('/')) location.hash = '#' + to
  })
}
