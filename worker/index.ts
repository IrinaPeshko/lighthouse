import { z } from 'zod'
import { recSchema, syncRequestSchema } from '../shared/schema/records'
import type { Rec } from '../shared/domain/types'
import { runReminders, sendTest, type PushEnv } from './reminders'
import { applyBatch, type Stored } from './syncCore'

interface Env extends PushEnv {
  RESEND_API_KEY?: string
  MAIL_FROM?: string
  DEV_LOG_CODES?: string
}

const subSchema = z.object({
  endpoint: z.string().url().startsWith('https://').max(1000),
  keys: z.object({ p256dh: z.string().min(40).max(200), auth: z.string().min(10).max(100) }),
})
const kindSchema = z.object({ kind: z.enum(['habit', 'main', 'evening']) })

/** Напоминания: подписка устройства, состояние, отметка «открыто», пробное. */
async function push(route: string, req: Request, env: Env, userId: string): Promise<Response | null> {
  const body = req.method === 'POST' ? ((await req.json().catch(() => ({}))) as unknown) : undefined
  if (route === 'POST /api/push/subscribe') {
    const p = subSchema.safeParse(body)
    if (!p.success) return json({ error: 'Неверная подписка' }, 400)
    await env.DB.prepare(
      'INSERT INTO push_subs (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth',
    ).bind(p.data.endpoint, userId, p.data.keys.p256dh, p.data.keys.auth, Date.now()).run()
    return json({ ok: true })
  }
  if (route === 'POST /api/push/unsubscribe') {
    const endpoint = (body as { endpoint?: unknown } | undefined)?.endpoint
    if (typeof endpoint === 'string') await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?').bind(endpoint, userId).run()
    return json({ ok: true })
  }
  if (route === 'POST /api/push/opened' || route === 'POST /api/push/reset') {
    const p = kindSchema.safeParse(body)
    if (p.success) await env.DB.prepare('UPDATE push_state SET ignored = 0, paused = 0 WHERE user_id = ? AND kind = ?').bind(userId, p.data.kind).run()
    return json({ ok: true })
  }
  if (route === 'GET /api/push/status') {
    const devices = await env.DB.prepare('SELECT COUNT(*) AS n FROM push_subs WHERE user_id = ?').bind(userId).first<{ n: number }>()
    const state = (await env.DB.prepare('SELECT kind, ignored, paused FROM push_state WHERE user_id = ?').bind(userId).all<{ kind: string; ignored: number; paused: number }>()).results
    return json({ devices: devices?.n ?? 0, state, ready: !!env.VAPID_PUBLIC_KEY })
  }
  if (route === 'POST /api/push/test') {
    if (await limited(env, `test:${userId}`, 10)) return json({ error: 'Слишком часто' }, 429)
    const n = await sendTest(env, userId)
    return n < 0 ? json({ error: 'Напоминания не настроены на сервере' }, 503) : json({ sent: n })
  }
  return null
}

const CODE_TTL = 10 * 60 * 1000
const CODE_ATTEMPTS = 5
const SESSION_TTL = 400 * 24 * 60 * 60 * 1000
const REQUESTS_PER_HOUR = 5

const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } })

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function randomHex(bytes: number): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function sixDigits(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0
  return String(n % 1_000_000).padStart(6, '0')
}

const normEmail = (e: unknown) => (typeof e === 'string' ? e.trim().toLowerCase() : '')
const allowed = (env: Env, email: string) =>
  (env.ALLOWED_EMAILS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).includes(email)

function cookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.get('cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return v.join('=')
  }
  return undefined
}

const sessionCookie = (token: string, maxAgeSec: number) =>
  `session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`

async function userFrom(req: Request, env: Env): Promise<{ id: string; email: string } | null> {
  const token = cookie(req, 'session')
  if (!token) return null
  const row = await env.DB.prepare(
    'SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?',
  ).bind(await sha256(token), Date.now()).first<{ id: string; email: string }>()
  return row ?? null
}

/** Не больше N событий за час по ключу. */
async function limited(env: Env, key: string, max: number): Promise<boolean> {
  const hourAgo = Date.now() - 3600_000
  await env.DB.prepare('DELETE FROM auth_log WHERE at < ?').bind(hourAgo).run()
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM auth_log WHERE key = ? AND at >= ?').bind(key, hourAgo).first<{ n: number }>()
  if ((row?.n ?? 0) >= max) return true
  await env.DB.prepare('INSERT INTO auth_log (key, at) VALUES (?, ?)').bind(key, Date.now()).run()
  return false
}

async function sendCode(env: Env, email: string, code: string): Promise<void> {
  if (env.DEV_LOG_CODES === '1') {
    console.log(`Код входа для ${email}: ${code}`)
    return
  }
  if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY не задан')
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM ?? 'Маяк <onboarding@resend.dev>',
      to: [email],
      subject: `Код входа в Маяк: ${code}`,
      text: `Ваш код: ${code}\n\nОн действует 10 минут. Если вы не входили в Маяк, просто удалите это письмо.`,
    }),
  })
  if (!res.ok) throw new Error(`Resend ${res.status}`)
}

async function requestCode(req: Request, env: Env): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as { email?: unknown }
  const email = normEmail(body.email)
  const ip = req.headers.get('cf-connecting-ip') ?? 'local'
  if (await limited(env, `ip:${ip}`, REQUESTS_PER_HOUR * 4)) return json({ error: 'Слишком много попыток. Попробуйте через час.' }, 429)
  // Ответ одинаковый для любой почты: по нему нельзя узнать, разрешён ли адрес.
  if (!email || !allowed(env, email)) return json({ ok: true })
  if (await limited(env, `mail:${email}`, REQUESTS_PER_HOUR)) return json({ ok: true })
  const code = sixDigits()
  await env.DB.prepare(
    'INSERT INTO codes (email, hash, expires_at, attempts) VALUES (?, ?, ?, 0) ON CONFLICT(email) DO UPDATE SET hash = excluded.hash, expires_at = excluded.expires_at, attempts = 0',
  ).bind(email, await sha256(`${email}:${code}`), Date.now() + CODE_TTL).run()
  try {
    await sendCode(env, email, code)
  } catch (e) {
    console.error('Письмо не отправлено', e instanceof Error ? e.message : e)
  }
  return json({ ok: true })
}

async function verifyCode(req: Request, env: Env): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as { email?: unknown; code?: unknown }
  const email = normEmail(body.email)
  const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : ''
  if (!email || code.length !== 6) return json({ error: 'Неверный код' }, 400)
  const row = await env.DB.prepare('SELECT hash, expires_at, attempts FROM codes WHERE email = ?').bind(email).first<{ hash: string; expires_at: number; attempts: number }>()
  if (!row || row.expires_at < Date.now() || row.attempts >= CODE_ATTEMPTS) return json({ error: 'Код устарел. Запросите новый.' }, 401)
  if (row.hash !== (await sha256(`${email}:${code}`))) {
    await env.DB.prepare('UPDATE codes SET attempts = attempts + 1 WHERE email = ?').bind(email).run()
    return json({ error: 'Неверный код' }, 401)
  }
  await env.DB.prepare('DELETE FROM codes WHERE email = ?').bind(email).run()
  let user = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<{ id: string }>()
  if (!user) {
    user = { id: crypto.randomUUID() }
    await env.DB.prepare('INSERT INTO users (id, email, rev, created_at) VALUES (?, ?, 0, ?)').bind(user.id, email, Date.now()).run()
  }
  const token = randomHex(32)
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), user.id, Date.now() + SESSION_TTL).run()
  return json({ email }, 200, { 'set-cookie': sessionCookie(token, SESSION_TTL / 1000) })
}

interface Row { id: string; type: string; data: string; updated_at: number; device_id: string; deleted_at: number | null; rev: number }

const fromRow = (r: Row): Stored => ({
  id: r.id, type: r.type as Rec['type'], data: JSON.parse(r.data) as unknown, updatedAt: r.updated_at, deviceId: r.device_id, deletedAt: r.deleted_at, rev: r.rev,
})

async function sync(req: Request, env: Env, userId: string): Promise<Response> {
  const parsed = syncRequestSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: 'Неверный формат' }, 400)
  const { since, records, shadowSync = false } = parsed.data
  const user = await env.DB.prepare('SELECT rev FROM users WHERE id = ?').bind(userId).first<{ rev: number }>()
  const existing = new Map<string, Stored>()
  const ids = [...new Set(records.map((r) => r.id))]
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90)
    const res = await env.DB.prepare(`SELECT * FROM records WHERE user_id = ? AND id IN (${chunk.map(() => '?').join(',')})`).bind(userId, ...chunk).all<Row>()
    for (const r of res.results) existing.set(r.id, fromRow(r))
  }
  const batch = applyBatch(existing, records as Rec[], user?.rev ?? 0, Date.now(), shadowSync)
  if (batch.changed.length) {
    const upsert = env.DB.prepare(
      `INSERT INTO records (user_id, id, type, data, updated_at, device_id, deleted_at, rev) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, id) DO UPDATE SET type = excluded.type, data = excluded.data, updated_at = excluded.updated_at,
       device_id = excluded.device_id, deleted_at = excluded.deleted_at, rev = excluded.rev`,
    )
    await env.DB.batch([
      ...batch.changed.map((r) => upsert.bind(userId, r.id, r.type, JSON.stringify(r.data), r.updatedAt, r.deviceId, r.deletedAt, r.rev)),
      env.DB.prepare('UPDATE users SET rev = ? WHERE id = ?').bind(batch.rev, userId),
    ])
  }
  const typeFilter = shadowSync ? '' : " AND type NOT IN ('shadow', 'urge')"
  const out = await env.DB.prepare(`SELECT * FROM records WHERE user_id = ? AND rev > ?${typeFilter} ORDER BY rev LIMIT 5000`).bind(userId, since).all<Row>()
  const recs = out.results.map(fromRow)
  const rev = recs.length === 5000 ? (recs.at(-1)?.rev ?? batch.rev) : batch.rev
  return json({ rev, records: recs.map(({ rev: _rev, ...r }) => recSchema.parse(r)) })
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    if (!url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 })
    if (req.method === 'POST') {
      const origin = req.headers.get('origin')
      if (origin && origin !== url.origin) return json({ error: 'Чужой источник' }, 403)
    }
    try {
      const route = `${req.method} ${url.pathname}`
      if (route === 'POST /api/auth/request') return await requestCode(req, env)
      if (route === 'POST /api/auth/verify') return await verifyCode(req, env)
      const user = await userFrom(req, env)
      if (route === 'POST /api/auth/logout') {
        const token = cookie(req, 'session')
        if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run()
        return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0) })
      }
      if (route === 'GET /api/push/key') return json({ key: env.VAPID_PUBLIC_KEY ?? null })
      if (!user) return json({ error: 'Нужен вход' }, 401)
      if (route === 'GET /api/auth/me') return json({ email: user.email })
      if (url.pathname.startsWith('/api/push/')) {
        const r = await push(route, req, env, user.id)
        if (r) return r
      }
      if (route === 'POST /api/sync') return await sync(req, env, user.id)
      if (route === 'POST /api/data/delete') {
        // rev не сбрасывается: иначе другие устройства пропустят новые записи.
        await env.DB.batch([
          env.DB.prepare('DELETE FROM records WHERE user_id = ?').bind(user.id),
          env.DB.prepare('DELETE FROM push_subs WHERE user_id = ?').bind(user.id),
        ])
        return json({ ok: true })
      }
      return json({ error: 'Не найдено' }, 404)
    } catch (e) {
      console.error(e instanceof Error ? e.message : e)
      return json({ error: 'Ошибка сервера' }, 500)
    }
  },

  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runReminders(env))
  },
} satisfies ExportedHandler<Env>
