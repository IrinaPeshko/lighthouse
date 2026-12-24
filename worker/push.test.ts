import { describe, expect, it } from 'vitest'
import { b64u, ecdh, encrypt, unb64u, vapidAuth } from './push'

const dec = new TextDecoder()

async function hkdf(salt: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: string | Uint8Array<ArrayBuffer>, len: number) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  const i = typeof info === 'string' ? new TextEncoder().encode(info) : info
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: i }, key, len * 8))
}

/** Расшифровка со стороны браузера по RFC 8291 — независимая от кода отправителя. */
async function decryptAsBrowser(body: Uint8Array<ArrayBuffer>, ua: CryptoKeyPair, auth: Uint8Array<ArrayBuffer>): Promise<string> {
  const salt = body.slice(0, 16)
  const rs = new DataView(body.buffer, body.byteOffset).getUint32(16)
  expect(rs).toBe(4096)
  const idlen = body[20] ?? 0
  const asPublic = body.slice(21, 21 + idlen)
  const cipher = body.slice(21 + idlen)
  const uaPublic = new Uint8Array((await crypto.subtle.exportKey('raw', ua.publicKey)) as ArrayBuffer)
  const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits(ecdh(asKey), ua.privateKey, 256))
  const info = new Uint8Array([...new TextEncoder().encode('WebPush: info\0'), ...uaPublic, ...asPublic])
  const ikm = await hkdf(auth, shared, info, 32)
  const cek = await hkdf(salt, ikm, 'Content-Encoding: aes128gcm\0', 16)
  const nonce = await hkdf(salt, ikm, 'Content-Encoding: nonce\0', 12)
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt'])
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, cipher))
  expect(plain.at(-1)).toBe(2)
  return dec.decode(plain.slice(0, -1))
}

describe('web push', () => {
  it('браузер расшифровывает сообщение', async () => {
    const ua = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair
    const auth = crypto.getRandomValues(new Uint8Array(16))
    const sub = { endpoint: 'https://push.example/x', p256dh: b64u((await crypto.subtle.exportKey('raw', ua.publicKey)) as ArrayBuffer), auth: b64u(auth) }
    const body = await encrypt(sub, new TextEncoder().encode('{"body":"Время для привычки"}'))
    expect(await decryptAsBrowser(body, ua, auth)).toBe('{"body":"Время для привычки"}')
  })

  it('подпись VAPID проверяется публичным ключом', async () => {
    const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair
    const publicKey = b64u((await crypto.subtle.exportKey('raw', kp.publicKey)) as ArrayBuffer)
    const privateJwk = JSON.stringify(await crypto.subtle.exportKey('jwk', kp.privateKey))
    const header = await vapidAuth('https://web.push.apple.com/abc', { publicKey, privateJwk, subject: 'mailto:a@b.c' }, 0)
    const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header)
    expect(m?.[4]).toBe(publicKey)
    const claims = JSON.parse(dec.decode(unb64u(m?.[2] ?? ''))) as { aud: string; exp: number }
    expect(claims.aud).toBe('https://web.push.apple.com')
    expect(claims.exp).toBe(12 * 3600)
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, kp.publicKey, unb64u(m?.[3] ?? ''), new TextEncoder().encode(`${m?.[1]}.${m?.[2]}`))
    expect(ok).toBe(true)
  })
})
