// Календарные даты — строки YYYY-MM-DD. Арифметика идёт по календарю, без часовых поясов.
export type LocalDate = string

const pad = (n: number) => String(n).padStart(2, '0')

function parts(d: LocalDate): [number, number, number] {
  const [y, m, day] = d.split('-').map(Number)
  return [y ?? 1970, m ?? 1, day ?? 1]
}

function fromUtc(t: number): LocalDate {
  const x = new Date(t)
  return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`
}

export function addDays(d: LocalDate, n: number): LocalDate {
  const [y, m, day] = parts(d)
  return fromUtc(Date.UTC(y, m - 1, day + n))
}

export function diffDays(a: LocalDate, b: LocalDate): number {
  const [y1, m1, d1] = parts(a)
  const [y2, m2, d2] = parts(b)
  return Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / 86400000)
}

/** 0 — понедельник, 6 — воскресенье. */
export function weekday(d: LocalDate): number {
  const [y, m, day] = parts(d)
  return (new Date(Date.UTC(y, m - 1, day)).getUTCDay() + 6) % 7
}

export function weekStart(d: LocalDate): LocalDate {
  return addDays(d, -weekday(d))
}

/** Ключ ISO-недели: 2026-W52. */
export function isoWeek(d: LocalDate): string {
  const thursday = addDays(d, 3 - weekday(d))
  const year = parts(thursday)[0]
  const firstThursday = addDays(`${year}-01-04`, 3 - weekday(`${year}-01-04`))
  const week = diffDays(thursday, firstThursday) / 7 + 1
  return `${year}-W${pad(week)}`
}

/** Дата игрового дня для местного времени `now`: до dayStartHour ещё идёт вчерашний день. */
export function localDateOf(now: Date, dayStartHour: number): LocalDate {
  const shifted = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() - dayStartHour, now.getMinutes())
  return `${shifted.getFullYear()}-${pad(shifted.getMonth() + 1)}-${pad(shifted.getDate())}`
}

export function range(from: LocalDate, to: LocalDate): LocalDate[] {
  const out: LocalDate[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}
