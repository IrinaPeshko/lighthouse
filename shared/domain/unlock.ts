import { diffDays, type LocalDate } from './dates'

/** Разделы, которые открываются постепенно в первую неделю. Номер — день, с которого раздел открыт. */
export const UNLOCK_DAY = {
  evening: 2,
  sort: 3,
  map: 4,
  focus: 5,
  shadows: 6,
  journal: 7,
} as const

export type Feature = keyof typeof UNLOCK_DAY
export type FirstPath = 'new' | 'stop' | 'clear'

/** Что выбрано на первом входе, доступно сразу. */
const BY_PATH: Record<FirstPath, Feature[]> = { new: [], stop: ['shadows'], clear: ['sort'] }

export function dayNumber(created: LocalDate, today: LocalDate): number {
  return diffDays(today, created) + 1
}

export function isUnlocked(f: Feature, created: LocalDate, today: LocalDate, manual: readonly string[] = [], path?: FirstPath): boolean {
  return dayNumber(created, today) >= UNLOCK_DAY[f] || manual.includes(f) || (!!path && BY_PATH[path].includes(f))
}

/** Разделы, которые открылись именно сегодня (для тихой подсказки «Новое на острове»). */
export function unlockedToday(created: LocalDate, today: LocalDate): Feature[] {
  const n = dayNumber(created, today)
  return (Object.keys(UNLOCK_DAY) as Feature[]).filter((f) => UNLOCK_DAY[f] === n)
}
