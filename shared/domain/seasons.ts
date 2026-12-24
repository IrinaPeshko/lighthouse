import { addDays, diffDays, type LocalDate, weekday } from './dates'

export const SEASON_WEEKS = 10

export type Weather = 'clear' | 'wind' | 'mist' | 'stars' | 'rain'

export interface SeasonInfo { index: number; week: number; daysLeft: number; ended: boolean; start: LocalDate }

/** Сезон — 10 недель от начала. Свет и уровни не обнуляются, меняются палитра и погода. */
export function seasonOf(start: LocalDate, today: LocalDate): SeasonInfo {
  const days = Math.max(0, diffDays(today, start))
  const index = Math.floor(days / (SEASON_WEEKS * 7))
  const inSeason = days - index * SEASON_WEEKS * 7
  return { index, week: Math.floor(inSeason / 7) + 1, daysLeft: SEASON_WEEKS * 7 - inSeason, ended: false, start }
}

/** Новый старт удобнее с понедельника: сегодня, если сегодня понедельник, иначе ближайший. */
export function nextFreshStart(today: LocalDate): LocalDate {
  const wd = weekday(today)
  return wd === 0 ? today : addDays(today, 7 - wd)
}
