import { BALANCE } from './balance'
import { diffDays, type LocalDate } from './dates'
import type { ThoughtData } from './types'

const S = BALANCE.shells

/**
 * Состояние записи Трюма на сегодня. «Унесло течением» вычисляется, а не хранится:
 * иначе устройства спорили бы при синхронизации.
 */
export type ShellState =
  | 'hold' // обычная мысль Трюма
  | 'visible' // ракушка на «Сегодня»
  | 'upcoming' // появится позже (завтра или в день случая)
  | 'drifted' // унесло течением
  | 'someday'
  | 'occasion' // по случаю без даты
  | 'done'
  | 'released'
  | 'expired' // отпущено больше 30 дней назад

export function shellState(t: ThoughtData, today: LocalDate): ShellState {
  if (t.status === 'done') return 'done'
  if (t.status === 'released') return t.closedOn && diffDays(today, t.closedOn) > S.restoreDays ? 'expired' : 'released'
  const lane = t.lane ?? 'hold'
  if (lane === 'hold') return 'hold'
  if (lane === 'someday') return 'someday'
  if (!t.shownFrom) return lane === 'occasion' ? 'occasion' : 'hold'
  if (today < t.shownFrom) return 'upcoming'
  return diffDays(today, t.shownFrom) < S.visibleDays ? 'visible' : 'drifted'
}

export interface ThoughtRef { id: string; data: ThoughtData; updatedAt?: number }

/** Ракушки на «Сегодня»: не больше пяти, сначала «По случаю» с датой, затем новые раньше старых. */
export function todayShells<T extends ThoughtRef>(items: T[], today: LocalDate): { shown: T[]; more: boolean } {
  const visible = items
    .filter((t) => shellState(t.data, today) === 'visible')
    .sort((a, b) => {
      const occ = Number(b.data.lane === 'occasion') - Number(a.data.lane === 'occasion')
      if (occ) return occ
      const from = (b.data.shownFrom ?? '').localeCompare(a.data.shownFrom ?? '')
      if (from) return from
      return (b.updatedAt ?? 0) - (a.updatedAt ?? 0) || b.id.localeCompare(a.id)
    })
  return { shown: visible.slice(0, S.todayMax), more: visible.length > S.todayMax }
}

/** «Отпустить всё» трогает только унесённое течением. */
export function driftedIds(items: ThoughtRef[], today: LocalDate): string[] {
  return items.filter((t) => shellState(t.data, today) === 'drifted').map((t) => t.id)
}

/** Детерминированный id дела из мысли: двойное нажатие «Важно не забыть» не создаст второе дело. */
export const importantTaskId = (sourceId: string) => `task-from-${sourceId}`
