import { BALANCE } from './balance'

/** Сколько света стоит переход с уровня L на следующий. */
export const levelCost = (level: number) => BALANCE.levels.base + BALANCE.levels.step * (level - 1)

/** Всего света, чтобы достичь уровня n. */
export function lightForLevel(n: number): number {
  let sum = 0
  for (let l = 1; l < n; l++) sum += levelCost(l)
  return sum
}

export function levelOf(total: number): { level: number; into: number; need: number } {
  let level = 1
  let rest = total
  while (rest >= levelCost(level)) {
    rest -= levelCost(level)
    level++
  }
  return { level, into: rest, need: levelCost(level) }
}
