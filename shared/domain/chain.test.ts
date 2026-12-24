import { describe, expect, it } from 'vitest'
import { addDays } from './dates'
import { habitStats, makePlanner, type HabitRef } from './habit'
import type { MarkKind } from './types'

const MON = '2026-12-07'
const english: HabitRef = { id: 'en', data: { name: 'Английский', anchor: 'Урок', mini: 'Открыть урок', created: MON, schedule: [{ from: MON, days: [1, 3] }] } }
const sport: HabitRef = { id: 'sp', data: { name: 'Спорт', anchor: 'После «Английский»', mini: '5 минут', created: MON, schedule: [{ from: MON, days: [1, 3] }], after: 'en', afterFrom: MON } }

function setup(enDays: number[], spDays: number[], today: string, extra: HabitRef[] = []) {
  const marks = new Map<string, Map<string, MarkKind>>([
    ['en', new Map(enDays.map((i) => [addDays(MON, i), 'min' as MarkKind]))],
    ['sp', new Map(spDays.map((i) => [addDays(MON, i), 'min' as MarkKind]))],
  ])
  const planner = makePlanner([english, sport, ...extra], marks, today)
  const stats = habitStats(sport.data, marks.get('sp') ?? new Map(), today, (d) => planner.planned('sp', d))
  return { planner, stats }
}

describe('якорь — другая привычка', () => {
  it('спорт запланирован в те дни, когда английский был', () => {
    const { planner } = setup([1, 3], [], addDays(MON, 6))
    expect(planner.planned('sp', addDays(MON, 1))).toBe(true)
    expect(planner.planned('sp', addDays(MON, 2))).toBe(false)
  })
  it('урок перенесли со вторника на среду — спорт переехал вместе с ним', () => {
    const { planner, stats } = setup([2, 3], [2, 3], addDays(MON, 6))
    expect(planner.planned('sp', addDays(MON, 1))).toBe(false)
    expect(planner.planned('sp', addDays(MON, 2))).toBe(true)
    expect(stats.days.get(addDays(MON, 1))).toBe('off')
    expect(stats.rhythm).toEqual({ done: 2, of: 2 })
  })
  it('урока не было — спорт не пропуск', () => {
    const { stats } = setup([3], [3], addDays(MON, 6))
    expect(stats.days.get(addDays(MON, 1))).toBe('off')
    expect([...stats.days.values()].includes('miss')).toBe(false)
  })
  it('урок был, спорта нет — обычный пропуск по правилам щитов', () => {
    const { stats } = setup([1, 3], [3], addDays(MON, 6))
    expect(stats.days.get(addDays(MON, 1))).not.toBe('full')
    expect(['miss', 'shield', 'repaired']).toContain(stats.days.get(addDays(MON, 1)))
  })
  it('на «Сегодня» спорт появляется после отметки английского', () => {
    const tue = addDays(MON, 1)
    expect(setup([], [], tue).planner.visibleToday('sp')).toBe(false)
    expect(setup([1], [], tue).planner.visibleToday('sp')).toBe(true)
    expect(setup([], [], tue).planner.planned('sp', tue)).toBe(true)
  })
  it('другую привычку отпустили — действует собственное расписание', () => {
    const released: HabitRef = { ...english, data: { ...english.data, released: MON } }
    const marks = new Map<string, Map<string, MarkKind>>()
    const p = makePlanner([released, sport], marks, addDays(MON, 6))
    expect(p.planned('sp', addDays(MON, 1))).toBe(true)
    expect(p.planned('sp', addDays(MON, 2))).toBe(false)
  })
  it('цепочку нельзя замкнуть в круг', () => {
    const { planner } = setup([], [], MON)
    expect(planner.canChain('en', 'sp')).toBe(false)
    expect(planner.canChain('sp', 'en')).toBe(true)
  })
})
