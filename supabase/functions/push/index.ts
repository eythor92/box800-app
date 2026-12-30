// BOX800 – sendir tilkynningar í síma (Web Push). Keyrir sem Edge Function í Supabase undir nafninu „push“.
// Gagnagrunnurinn kallar á þetta og sendir allt með: tækin, textann og undirskriftarlykilinn.
// Hér eru engin leyndarmál geymd og aðeins er sent á þekktar tilkynningaþjónustur símanna.
const HOSTS = [/\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/]
const enc = new TextEncoder()

const b64 = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const cat = (...p: Uint8Array[]) => {
  const r = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0
  for (const x of p) { r.set(x, i); i += x.length }
  return r
}
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8))
}

/** Dulkóðar textann svo aðeins síminn sjálfur geti lesið hann (RFC 8291) */
export async function encrypt(text: string, p256dh: string, auth: string): Promise<Uint8Array> {
  const uaPub = unb64(p256dh)
  const me = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair
  const myPub = new Uint8Array(await crypto.subtle.exportKey('raw', me.publicKey))
  const peer = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, me.privateKey, 256))
  const ikm = await hkdf(unb64(auth), shared, cat(enc.encode('WebPush: info\0'), uaPub, myPub), 32)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const key = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12)
  const aes = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt'])
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, cat(enc.encode(text), new Uint8Array([2]))))
  return cat(salt, new Uint8Array([0, 0, 16, 0, myPub.length]), myPub, body)
}

/** Undirskrift sem sannar að tilkynningin komi frá BOX800 (VAPID, RFC 8292) */
export async function vapid(origin: string, pub: string, priv: JsonWebKey, sub: string): Promise<string> {
  const { crv, d, kty, x, y } = priv
  const k = await crypto.subtle.importKey('jwk', { crv, d, kty, x, y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const part = (o: unknown) => b64(enc.encode(JSON.stringify(o)))
  const data = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub })
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, enc.encode(data))
  return `vapid t=${data}.${b64(sig)}, k=${pub}`
}

export async function handle(req: Request): Promise<Response> {
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } })
  if (req.method !== 'POST') return json({ ok: true, name: 'box800-push' })
  let m: { subs: { endpoint: string; p256dh: string; auth: string }[]; message: unknown; vapid: { public: string; private: JsonWebKey; sub: string } }
  try { m = await req.json() } catch { return json({ error: 'json' }, 400) }
  if (!Array.isArray(m?.subs) || !m.vapid?.private || !m.message) return json({ error: 'vantar gögn' }, 400)

  const gone: string[] = [], failed: { status: number; text: string }[] = []
  let sent = 0
  await Promise.all(m.subs.slice(0, 50).map(async (s) => {
    try {
      const u = new URL(s.endpoint)
      if (u.protocol !== 'https:' || !HOSTS.some((h) => h.test(u.hostname))) { gone.push(s.endpoint); return }
      const r = await fetch(u, {
        method: 'POST', body: await encrypt(JSON.stringify(m.message), s.p256dh, s.auth),
        headers: {
          'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '43200', Urgency: 'high',
          Authorization: await vapid(u.origin, m.vapid.public, m.vapid.private, m.vapid.sub),
        },
      })
      if (r.ok) sent++
      else if (r.status === 404 || r.status === 410) gone.push(s.endpoint)
      else failed.push({ status: r.status, text: (await r.text()).slice(0, 200) })
    } catch (e) { failed.push({ status: 0, text: String(e).slice(0, 200) }) }
  }))
  return json({ sent, gone, failed })
}

// deno-lint-ignore no-explicit-any
const D = (globalThis as any).Deno
if (D?.serve) D.serve(handle)
