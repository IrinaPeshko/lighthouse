import { addDays, type LocalDate } from '../shared/domain/dates'
import { makePlanner } from '../shared/domain/habit'
import { dueReminders, IGNORED_STOP, REMINDER_TEXT, toMinutes, WINDOW_MIN, type ReminderKind, type RemindSettings } from '../shared/domain/reminders'
import type { HabitData, MarkData, MarkKind, SettingsData, TaskData } from '../shared/domain/types'
import { sendPush, type PushSub, type Vapid } from './push'

export interface PushEnv {
  DB: D1Database
  VAPID_PUBLIC_KEY?: string
  VAPID_PRIVATE_JWK?: string
  ALLOWED_EMAILS?: string
}

type Settings = Partial<SettingsData> & { remind?: RemindSettings; tz?: string }

export function vapidFrom(env: PushEnv): Vapid | null {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_JWK) return null
  const first = (env.ALLOWED_EMAILS ?? '').split(',')[0]?.trim()
  return { publicKey: env.VAPID_PUBLIC_KEY, privateJwk: env.VAPID_PRIVATE_JWK, subject: first ? `mailto:${first}` : 'mailto:noreply@example.com' }
}

/** Местная дата игрового дня и минуты от полуночи в часовом поясе пользователя. */
export function localNow(tz: string, now: Date, dayStartHour: number): { date: LocalDate; minutes: number } {
  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now)
  } catch {
    parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now)
  }
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '0'
  const hour = Number(get('hour'))
  const calendar = `${get('year')}-${get('month')}-${get('day')}`
  return { date: hour < dayStartHour ? addDays(calendar, -1) : calendar, minutes: hour * 60 + Number(get('minute')) }
}

const rows = async <T>(db: D1Database, sql: string, ...args: unknown[]): Promise<T[]> =>
  (await db.prepare(sql).bind(...args).all<{ data: string }>()).results.map((r) => JSON.parse(r.data) as T)

async function sendToUser(env: PushEnv, userId: string, message: object, v: Vapid): Promise<number> {
  const subs = (await env.DB.prepare('SELECT endpoint, p256dh, auth FROM push_subs WHERE user_id = ?').bind(userId).all<PushSub>()).results
  let ok = 0
  for (const s of subs) {
    try {
      const status = await sendPush(s, message, v)
      if (status === 404 || status === 410) await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(s.endpoint).run()
      else if (status < 300) ok++
      else console.error('push status', status)
    } catch (e) {
      console.error('push failed', e instanceof Error ? e.message : e)
    }
  }
  return ok
}

export async function sendTest(env: PushEnv, userId: string): Promise<number> {
  const v = vapidFrom(env)
  if (!v) return -1
  return sendToUser(env, userId, { title: 'Маяк', body: 'Так будут выглядеть напоминания. Тихо и коротко.', kind: 'test' }, v)
}

/** Задание по расписанию: выбрать созревшие напоминания и отправить каждое не больше одного раза. */
export async function runReminders(env: PushEnv, now = new Date()): Promise<void> {
  const v = vapidFrom(env)
  if (!v) return
  const users = (await env.DB.prepare('SELECT DISTINCT user_id FROM push_subs').all<{ user_id: string }>()).results
  for (const { user_id: userId } of users) {
    try {
      await remindUser(env, userId, now, v)
    } catch (e) {
      console.error('reminders', e instanceof Error ? e.message : e)
    }
  }
}

async function remindUser(env: PushEnv, userId: string, now: Date, v: Vapid) {
  const [settings] = await rows<Settings>(env.DB, "SELECT data FROM records WHERE user_id = ? AND id = 'settings' AND deleted_at IS NULL", userId)
  const remind = settings?.remind
  if (!remind || (!remind.habit && !remind.main && !remind.evening)) return
  const { date, minutes } = localNow(settings.tz ?? 'UTC', now, settings.dayStartHour ?? 4)
  // Ранний выход: если ни одно напоминание по времени не подходит, базу дальше не читаем.
  const near = (t?: string | null) => {
    const at = toMinutes(t)
    return at !== null && minutes >= at && minutes < at + WINDOW_MIN
  }
  if (!near(remind.habit) && !near(remind.evening) && !remind.main) return

  const habitWindow = near(remind.habit)
  const habits = habitWindow
    ? (await env.DB.prepare("SELECT id, data FROM records WHERE user_id = ? AND type = 'habit' AND deleted_at IS NULL").bind(userId).all<{ id: string; data: string }>())
        .results.map((r) => ({ id: r.id, data: JSON.parse(r.data) as HabitData }))
    : []
  const marks = habitWindow
    ? await rows<MarkData>(env.DB, "SELECT data FROM records WHERE user_id = ? AND type = 'mark' AND json_extract(data, '$.date') = ? AND deleted_at IS NULL", userId, date)
    : []
  const mains = remind.main
    ? await rows<TaskData>(env.DB, "SELECT data FROM records WHERE user_id = ? AND type = 'task' AND json_extract(data, '$.date') = ? AND deleted_at IS NULL AND json_extract(data, '$.main') = 1", userId, date)
    : []
  const [day] = await rows<{ scroll?: boolean }>(env.DB, 'SELECT data FROM records WHERE user_id = ? AND id = ? AND deleted_at IS NULL', userId, `day:${date}`)
  const sent = (await env.DB.prepare('SELECT kind FROM push_log WHERE user_id = ? AND local_date = ?').bind(userId, date).all<{ kind: ReminderKind }>()).results.map((r) => r.kind)

  const marksByHabit = new Map<string, Map<string, MarkKind>>(marks.map((m) => [m.habitId, new Map([[m.date, m.kind]])]))
  const planner = makePlanner(habits, marksByHabit, date)
  const due = dueReminders(remind, {
    minutes,
    habitsPending: habits.some((h) => !h.data.released && planner.visibleToday(h.id) && !marksByHabit.has(h.id)),
    main: mains[0] ? { time: mains[0].time, done: mains[0].done } : null,
    scrollDone: !!day?.scroll,
    sent,
  })

  for (const kind of due) {
    const state = await env.DB.prepare('SELECT ignored, paused FROM push_state WHERE user_id = ? AND kind = ?').bind(userId, kind).first<{ ignored: number; paused: number }>()
    if (state?.paused) continue
    // Сначала занять ключ дня: повторный запуск задания не отправит то же напоминание.
    const claim = await env.DB.prepare('INSERT OR IGNORE INTO push_log (user_id, kind, local_date, sent_at) VALUES (?, ?, ?, ?)').bind(userId, kind, date, now.getTime()).run()
    if (!claim.meta.changes) continue
    const last = (state?.ignored ?? 0) >= IGNORED_STOP
    await sendToUser(env, userId, { ...REMINDER_TEXT[last ? 'last' : kind], kind }, v)
    await env.DB.prepare(
      'INSERT INTO push_state (user_id, kind, ignored, paused) VALUES (?, ?, 1, ?) ON CONFLICT(user_id, kind) DO UPDATE SET ignored = ignored + 1, paused = excluded.paused',
    ).bind(userId, kind, last ? 1 : 0).run()
  }
}
