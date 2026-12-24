import { BALANCE } from './balance'
import { addDays, diffDays, type LocalDate, range, weekday, weekStart } from './dates'
import type { HabitData, MarkKind } from './types'

const H = BALANCE.habit

export type DayState = 'full' | 'min' | 'shield' | 'miss' | 'repaired' | 'rest' | 'off'

export interface HabitStats {
  strength: number
  stage: number
  reps: number
  shieldsPerWeek: number
  shieldsLeft: number
  /** Состояние каждого дня от создания до сегодня. */
  days: Map<LocalDate, DayState>
  rhythm: { done: number; of: number }
  /** Неистраченные щиты прошедших недель: дата воскресенья → число щитов. */
  unusedShields: Map<LocalDate, number>
  plannedToday: boolean
}

export const STAGE_NAMES = ['Семя', 'Росток', 'Куст', 'Дерево', 'Роща'] as const

export function stageOf(s: number): number {
  return H.stages.filter((t) => s >= t).length
}

export function shieldsFor(plannedDays: number): number {
  if (plannedDays >= 6) return 2
  if (plannedDays >= 3) return 1
  return 0
}

export function grow(s: number): number {
  return s + H.gain * (100 - s)
}

export function penalize(s: number, missRun: number): number {
  const p = H.missPenalty[Math.min(missRun, H.missPenalty.length) - 1] ?? 0
  return s * (1 - p)
}

function scheduleOn(h: HabitData, d: LocalDate): number[] {
  let days: number[] = []
  for (const s of h.schedule) if (s.from <= d) days = s.days
  return days
}

function pausedOn(h: HabitData, d: LocalDate): boolean {
  return (h.pauses ?? []).some((p) => p.from <= d && (!p.to || d < p.to))
}

export function isActiveOn(h: HabitData, d: LocalDate): boolean {
  return d >= h.created && !(h.released && d >= h.released) && !pausedOn(h, d)
}

export function isPlanned(h: HabitData, d: LocalDate): boolean {
  return isActiveOn(h, d) && scheduleOn(h, d).includes(weekday(d))
}

/**
 * Сила привычки и всё, что из неё следует. Значения выводятся из отметок и
 * никогда не хранятся: исправленная отметка честно пересчитывает всё.
 */
export function habitStats(
  h: HabitData,
  marks: Map<LocalDate, MarkKind>,
  today: LocalDate,
  planFn: (d: LocalDate) => boolean = (d) => isPlanned(h, d),
): HabitStats {
  const days = new Map<LocalDate, DayState>()
  const unusedShields = new Map<LocalDate, number>()
  let s = 0
  let reps = 0
  let missRun = 0
  let shieldsLeft = 0
  let shieldsPerWeek = 0
  let transfers = 0
  const end = h.released && h.released <= today ? addDays(h.released, -1) : today

  for (let d = h.created; d <= end; d = addDays(d, 1)) {
    if (d === h.created || weekday(d) === 0) {
      const ws = weekStart(d)
      const week = range(ws, addDays(ws, 6)).filter((x) => x >= h.created)
      const planned = week.filter((x) => planFn(x)).length
      shieldsPerWeek = shieldsFor(planned)
      shieldsLeft = shieldsPerWeek
      transfers = planned <= 2 ? week.filter((x) => x <= today && !planFn(x) && isActiveOn(h, x) && marks.has(x)).length : 0
    }
    const mark = marks.get(d)
    const planned = planFn(d)
    if (mark && isActiveOn(h, d)) {
      s = grow(s)
      reps++
      missRun = 0
      days.set(d, mark)
    } else if (d === today) {
      days.set(d, planned ? 'rest' : 'off')
    } else if (!planned) {
      days.set(d, 'off')
    } else if (shieldsLeft > 0) {
      shieldsLeft--
      days.set(d, 'shield')
    } else if (transfers > 0) {
      transfers--
      days.set(d, 'shield')
    } else {
      missRun++
      s = penalize(s, missRun)
      days.set(d, 'miss')
    }
    if (weekday(d) === 6 && d < today && shieldsLeft > 0) unusedShields.set(d, shieldsLeft)
  }

  // Пропуск починен, если в ближайшие дни после него появилась отметка. Влияет только на ритм.
  for (const [d, st] of days) {
    if (st !== 'miss') continue
    for (let i = 1; i <= H.repairDays; i++) {
      if (marks.has(addDays(d, i))) {
        days.set(d, 'repaired')
        break
      }
    }
  }

  const from = addDays(today, -(H.rhythmDays - 1))
  let done = 0
  let of = 0
  for (const [d, st] of days) {
    if (d < from) continue
    if ((st === 'full' || st === 'min') && planFn(d)) {
      done++
      of++
    } else if (st === 'miss') of++
  }

  return {
    strength: Math.min(100, Math.max(0, s)),
    stage: stageOf(s),
    reps,
    shieldsPerWeek,
    shieldsLeft,
    days,
    rhythm: { done, of },
    unusedShields,
    plannedToday: planFn(today),
  }
}

/** Закреплена ли привычка: сила и две последние самооценки «само собой». */
export function isAnchored(strength: number, ratings: number[]): boolean {
  const last = ratings.slice(-2)
  return strength >= H.anchored && last.length === 2 && last.every((r) => r >= H.autoAnchored)
}

/** Пора ли спросить «Насколько это происходит само собой?» — раз в две недели. */
export function ratingDue(h: HabitData, lastRating: LocalDate | undefined, today: LocalDate): boolean {
  const since = lastRating ?? h.created
  return diffDays(today, since) >= 14
}

export interface HabitRef { id: string; data: HabitData }

/**
 * Расписание с учётом привязки «после другой привычки».
 * Прошлые дни: привязанная привычка запланирована, только если та, другая, действительно была отмечена.
 * Так перенос урока переносит и спорт, а несостоявшийся урок не делает спорт пропуском.
 * Сегодня и дальше: запланирована там же, где ожидается другая привычка.
 */
export function makePlanner(habits: HabitRef[], marksByHabit: Map<string, Map<LocalDate, MarkKind>>, today: LocalDate) {
  const byId = new Map(habits.map((h) => [h.id, h]))

  const parentOf = (h: HabitRef, d: LocalDate): HabitRef | undefined => {
    if (!h.data.after || (h.data.afterFrom && d < h.data.afterFrom)) return undefined
    const p = byId.get(h.data.after)
    return p && p.id !== h.id && !(p.data.released && p.data.released <= d) ? p : undefined
  }
  const marked = (id: string, d: LocalDate) => marksByHabit.get(id)?.has(d) ?? false

  const planned = (id: string, d: LocalDate, depth = 0): boolean => {
    const h = byId.get(id)
    if (!h) return false
    const p = depth < 8 ? parentOf(h, d) : undefined
    if (!p) return isPlanned(h.data, d)
    if (!isActiveOn(h.data, d)) return false
    if (marked(p.id, d)) return true
    return d >= today && planned(p.id, d, depth + 1)
  }

  /** Показывать ли сегодня на экране «Сегодня»: привязанная появляется, когда другая отмечена. */
  const visibleToday = (id: string): boolean => {
    const h = byId.get(id)
    if (!h) return false
    if (marked(id, today)) return true
    const p = parentOf(h, today)
    if (!p) return isPlanned(h.data, today)
    return isActiveOn(h.data, today) && marked(p.id, today)
  }

  /** Можно ли сделать `parentId` якорем для `id`, не замкнув цепочку в круг. */
  const canChain = (id: string, parentId: string): boolean => {
    let cur: string | undefined = parentId
    for (let i = 0; cur && i < 20; i++) {
      if (cur === id) return false
      cur = byId.get(cur)?.data.after
    }
    return true
  }

  return { planned, visibleToday, canChain }
}

export type Planner = ReturnType<typeof makePlanner>
