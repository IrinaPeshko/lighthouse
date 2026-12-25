import { BALANCE } from './balance'
import type { DayMode } from './types'

/** Сколько малых дел можно поставить на день: в полный день — больше. */
export const smallTaskLimit = (mode: DayMode | undefined): number =>
  mode === 'full' ? BALANCE.limits.smallTasksFull : BALANCE.limits.smallTasks

/** Длина фокуса по режиму дня. */
export const focusMinutes = (mode: DayMode | undefined): number => BALANCE.focusMinutes[mode ?? 'normal']
