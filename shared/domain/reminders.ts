export type ReminderKind = 'habit' | 'main' | 'evening'

export interface RemindSettings {
  habit?: string | null
  main?: boolean
  evening?: string | null
}

export interface ReminderState {
  /** Местное время в минутах от полуночи. */
  minutes: number
  habitsPending: boolean
  main: { time?: string; done?: boolean } | null
  scrollDone: boolean
  /** Уже отправленные сегодня виды. */
  sent: ReminderKind[]
}

export const MAX_PER_DAY = 3
/** Окно после назначенного времени: задание идёт раз в 5 минут, сбой одного запуска не теряет напоминание. */
export const WINDOW_MIN = 30

export function toMinutes(hhmm: string | null | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? '')
  if (!m) return null
  const v = Number(m[1]) * 60 + Number(m[2])
  return v >= 0 && v < 24 * 60 ? v : null
}

const inWindow = (now: number, at: number | null) => at !== null && now >= at && now < at + WINDOW_MIN

/** Какие напоминания пора отправить. Если дело уже сделано, напоминание не нужно. */
export function dueReminders(r: RemindSettings, s: ReminderState): ReminderKind[] {
  const out: ReminderKind[] = []
  if (inWindow(s.minutes, toMinutes(r.habit)) && s.habitsPending) out.push('habit')
  if (r.main && s.main && !s.main.done && inWindow(s.minutes, toMinutes(s.main.time))) out.push('main')
  if (inWindow(s.minutes, toMinutes(r.evening)) && !s.scrollDone) out.push('evening')
  return out.filter((k) => !s.sent.includes(k)).slice(0, Math.max(0, MAX_PER_DAY - s.sent.length))
}

/** Тексты без личных подробностей: их видно на заблокированном экране. Без упрёков. */
export const REMINDER_TEXT: Record<ReminderKind | 'last', { title: string; body: string }> = {
  habit: { title: 'Маяк', body: 'Время для привычки. Хватит минимума.' },
  main: { title: 'Маяк', body: 'Пора главного дела. Начните с первого движения.' },
  evening: { title: 'Маяк', body: 'Три минуты на вечерний свиток — и голова свободна.' },
  last: { title: 'Маяк', body: 'Маяк на месте. Напоминания пока помолчат — включить снова можно в настройках.' },
}

/** После скольких неоткрытых подряд предложить сменить время и после скольких замолчать. */
export const IGNORED_ASK = 3
export const IGNORED_STOP = 7
