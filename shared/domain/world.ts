import { BALANCE } from './balance'
import { addDays, diffDays, type LocalDate } from './dates'
import { habitStats, makePlanner, type HabitStats, type Planner } from './habit'
import { levelOf } from './levels'
import type { DayData, HabitData, MarkData, MarkKind, SettingsData, TaskData, UrgeData, WeekData } from './types'

const L = BALANCE.light

export interface Snapshot {
  settings: Pick<SettingsData, 'seed' | 'created'>
  habits: { id: string; data: HabitData }[]
  marks: MarkData[]
  tasks: { id: string; data: TaskData }[]
  days: Map<LocalDate, DayData>
  weeks: WeekData[]
  urges: UrgeData[]
}

export interface DayLight {
  /** Привычки и дела до потолка. */
  actions: number
  extras: number
  returnBonus: number
  shields: number
  total: number
  active: boolean
}

export interface World {
  habits: Map<string, HabitStats>
  light: Map<LocalDate, DayLight>
  total: number
  level: { level: number; into: number; need: number }
  activeDays: LocalDate[]
  lastActive: LocalDate | undefined
  finds: { date: LocalDate; index: number }[]
  planner: Planner
}

/** Свет за действия одного дня, без возвращения и щитов. */
export function actionLight(habitKinds: MarkKind[], tasks: { main?: boolean }[]): number {
  const habits = habitKinds.reduce((s, k) => s + (k === 'full' ? L.habitFull : L.habitMin), 0)
  const work = tasks.reduce((s, t) => s + (t.main ? L.mainTask : L.task), 0)
  return Math.min(L.actionCap, habits + work)
}

/** Детерминированное число 0..1 по строке: одинаково на всех устройствах. */
export function hash01(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0) / 0x100000000
}

function groupBy<T>(items: T[], key: (t: T) => string | undefined): Map<string, T[]> {
  const m = new Map<string, T[]>()
  for (const it of items) {
    const k = key(it)
    if (k === undefined) continue
    const list = m.get(k)
    if (list) list.push(it)
    else m.set(k, [it])
  }
  return m
}

export function computeWorld(snap: Snapshot, today: LocalDate, findCount: number): World {
  const marksByHabit = new Map<string, Map<LocalDate, MarkKind>>()
  for (const m of snap.marks) {
    let mm = marksByHabit.get(m.habitId)
    if (!mm) marksByHabit.set(m.habitId, (mm = new Map()))
    mm.set(m.date, m.kind)
  }
  const habits = new Map<string, HabitStats>()
  const liveHabitIds = new Set(snap.habits.map((h) => h.id))
  const planner = makePlanner(snap.habits, marksByHabit, today)
  for (const h of snap.habits) habits.set(h.id, habitStats(h.data, marksByHabit.get(h.id) ?? new Map(), today, (d) => planner.planned(h.id, d)))

  const marksByDay = groupBy(snap.marks.filter((m) => liveHabitIds.has(m.habitId)), (m) => m.date)
  const doneByDay = groupBy(snap.tasks.map((t) => t.data).filter((t) => t.done), (t) => t.doneDate)
  const plannedTasksByDay = groupBy(snap.tasks.map((t) => t.data), (t) => t.date ?? undefined)
  const urgesByDay = groupBy(snap.urges, (u) => u.date)
  const weeksByDay = groupBy(snap.weeks, (w) => w.date)
  const shieldsByDay = new Map<LocalDate, number>()
  for (const st of habits.values()) for (const [d, n] of st.unusedShields) shieldsByDay.set(d, (shieldsByDay.get(d) ?? 0) + n)

  let start = snap.settings.created
  for (const m of snap.marks) if (m.date < start) start = m.date
  for (const h of snap.habits) if (h.data.created < start) start = h.data.created

  const light = new Map<LocalDate, DayLight>()
  const activeDays: LocalDate[] = []
  let total = 0
  let lastBonus: LocalDate | undefined
  let prevActive = true

  for (let d = start; d <= today; d = addDays(d, 1)) {
    const marks = marksByDay.get(d) ?? []
    const done = doneByDay.get(d) ?? []
    const urges = urgesByDay.get(d) ?? []
    const dayData = snap.days.get(d)
    const waves = urges.filter((u) => u.wave && u.outcome === 'passed').length
    const slip = urges.some((u) => u.outcome === 'slipped')
    const weeks = weeksByDay.get(d)?.length ?? 0

    const actions = actionLight(marks.map((m) => m.kind), done)
    const extras =
      Math.min(waves, L.wavesPerDay) * L.wave + (slip ? L.slipRecord : 0) + (dayData?.scroll ? L.scroll : 0) + weeks * L.week
    const active = marks.length > 0 || done.length > 0 || waves > 0 || slip || !!dayData?.scroll || weeks > 0

    const yesterday = addDays(d, -1)
    const plannedYesterday =
      yesterday >= start &&
      (snap.habits.some((h) => planner.planned(h.id, yesterday)) || (plannedTasksByDay.get(yesterday)?.length ?? 0) > 0)
    let returnBonus = 0
    if (active && !prevActive && plannedYesterday && (!lastBonus || diffDays(d, lastBonus) >= L.returnCooldownDays)) {
      returnBonus = L.returnBonus
      lastBonus = d
    }
    const shields = (shieldsByDay.get(d) ?? 0) * L.unusedShield
    const dl: DayLight = { actions, extras, returnBonus, shields, total: actions + extras + returnBonus + shields, active }
    light.set(d, dl)
    total += dl.total
    if (active) activeDays.push(d)
    prevActive = active
  }

  const finds: World['finds'] = []
  let since = 0
  for (const d of activeDays) {
    since++
    if (hash01(`${snap.settings.seed}:${d}`) < BALANCE.finds.chance || since >= BALANCE.finds.guaranteeAfter) {
      finds.push({ date: d, index: Math.floor(hash01(`${snap.settings.seed}:find:${finds.length}`) * findCount) })
      since = 0
    }
  }

  return { habits, light, total, level: levelOf(total), activeDays, lastActive: activeDays.at(-1), finds, planner }
}
