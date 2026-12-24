import { describe, expect, it } from 'vitest'
import { addDays, isoWeek, localDateOf, weekday } from './dates'
import { grow, habitStats, penalize, stageOf } from './habit'
import { levelOf, lightForLevel } from './levels'
import { mergeRec } from './merge'
import { shadowStats } from './shadow'
import type { HabitData, MarkKind, Rec, UrgeData } from './types'
import { actionLight, computeWorld, type Snapshot } from './world'

const MON = '2026-12-07'
const daily = (created = MON): HabitData => ({ name: 'Растяжка', anchor: 'После кофе', mini: '1 минута', created, schedule: [{ from: created, days: [0, 1, 2, 3, 4, 5, 6] }] })

function repsTo(target: number) {
  let s = 0
  let n = 0
  while (s < target) {
    s = grow(s)
    n++
  }
  return n
}

function repsBack(start: number) {
  let s = penalize(start, 1)
  let n = 0
  while (s < start) {
    s = grow(s)
    n++
  }
  return n
}

describe('эталонные тесты из ARCHITECTURE.md', () => {
  it('повторений до 25, 50, 75, 85, 95', () => {
    expect([25, 50, 75, 85, 95].map(repsTo)).toEqual([7, 16, 31, 42, 66])
  })
  it('после одного неприкрытого пропуска', () => {
    expect([60, 80, 95].map(repsBack)).toEqual([1, 1, 4])
  })
  it('пять неприкрытых пропусков подряд при S = 60', () => {
    let s = 60
    for (let i = 1; i <= 5; i++) s = penalize(s, i)
    expect(s).toBeCloseTo(49.4, 2)
  })
  it('ежедневная привычка: ✓ ✓ – – – ✓ с двумя щитами', () => {
    const marks = new Map<string, MarkKind>([[MON, 'full'], [addDays(MON, 1), 'min'], [addDays(MON, 5), 'full']])
    const st = habitStats(daily(), marks, addDays(MON, 6))
    expect(st.strength).toBeCloseTo(12.82, 2)
    expect(st.days.get(addDays(MON, 2))).toBe('shield')
    expect(st.days.get(addDays(MON, 4))).toBe('repaired')
  })
  it('свет для уровней 2–10', () => {
    expect([2, 3, 4, 5, 6, 7, 8, 9, 10].map(lightForLevel)).toEqual([100, 250, 450, 700, 1000, 1350, 1750, 2200, 2700])
    expect(levelOf(260)).toEqual({ level: 3, into: 10, need: 200 })
  })
  it('свет за день с потолком', () => {
    expect(actionLight(['full', 'full', 'min'], [{ main: true }, {}]) + 5).toBe(51)
    expect(actionLight(['full', 'full', 'full'], [{ main: true }, {}, {}, {}]) + 5).toBe(65)
  })
})

describe('сила привычки', () => {
  it('всегда в пределах 0..100 и стадии растут', () => {
    let s = 0
    for (let i = 0; i < 500; i++) s = grow(s)
    expect(s).toBeLessThanOrEqual(100)
    expect(stageOf(0)).toBe(0)
    expect(stageOf(95)).toBe(4)
  })
  it('неплановый день без отметки ничего не меняет, сегодня без отметки — не пропуск', () => {
    const h: HabitData = { ...daily(), schedule: [{ from: MON, days: [0, 2, 4] }] }
    const st = habitStats(h, new Map([[MON, 'full' as MarkKind]]), addDays(MON, 1))
    expect(st.days.get(addDays(MON, 1))).toBe('off')
    expect(st.strength).toBeCloseTo(4.5)
  })
  it('изменение расписания действует с даты изменения', () => {
    const h: HabitData = { ...daily(), schedule: [{ from: MON, days: [0] }, { from: addDays(MON, 7), days: [] }] }
    const st = habitStats(h, new Map(), addDays(MON, 10))
    expect(st.days.get(MON)).toBe('miss')
    expect(st.days.get(addDays(MON, 7))).toBe('off')
  })
  it('перенос дня при 1–2 плановых днях в неделю', () => {
    const h: HabitData = { ...daily(), schedule: [{ from: MON, days: [0] }] }
    const st = habitStats(h, new Map([[addDays(MON, 3), 'min' as MarkKind]]), addDays(MON, 6))
    expect(st.days.get(MON)).toBe('shield')
  })
  it('пауза не считает дни плановыми', () => {
    const h: HabitData = { ...daily(), pauses: [{ from: MON }] }
    const st = habitStats(h, new Map(), addDays(MON, 5))
    expect([...st.days.values()].every((d) => d === 'off')).toBe(true)
  })
  it('ритм за 28 дней не считает прикрытые и починенные дни', () => {
    const marks = new Map<string, MarkKind>([[MON, 'full'], [addDays(MON, 1), 'min'], [addDays(MON, 5), 'full']])
    const st = habitStats(daily(), marks, addDays(MON, 6))
    expect(st.rhythm).toEqual({ done: 3, of: 3 })
  })
})

describe('даты', () => {
  it('день заканчивается в 4 утра', () => {
    expect(localDateOf(new Date(2026, 11, 25, 1, 30), 4)).toBe('2026-12-24')
    expect(localDateOf(new Date(2026, 11, 25, 4, 0), 4)).toBe('2026-12-25')
  })
  it('ISO-недели на стыке лет', () => {
    expect(isoWeek('2027-01-01')).toBe('2026-W53')
    expect(isoWeek('2026-01-01')).toBe('2026-W01')
    expect(isoWeek('2021-01-03')).toBe('2020-W53')
    expect(weekday('2026-12-24')).toBe(3)
  })
  it('переход на летнее время не ломает календарь', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29')
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30')
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26')
  })
})

const rec = (over: Partial<Rec>): Rec => ({ id: 'x', type: 'task', data: {}, updatedAt: 1, deviceId: 'a', deletedAt: null, ...over })

describe('слияние', () => {
  it('побеждает более поздняя версия, при равенстве — больший deviceId', () => {
    expect(mergeRec(rec({ updatedAt: 2 }), rec({ updatedAt: 1, deviceId: 'z' })).updatedAt).toBe(2)
    expect(mergeRec(rec({ deviceId: 'a' }), rec({ deviceId: 'b' })).deviceId).toBe('b')
  })
  it('снятая отметка не возвращается', () => {
    const on = rec({ id: 'mark:h:2026-12-24', type: 'mark', updatedAt: 10 })
    const off = { ...on, updatedAt: 20, deletedAt: 20 }
    expect(mergeRec(on, off).deletedAt).toBe(20)
    expect(mergeRec(off, on).deletedAt).toBe(20)
  })
  it('день сливается по полям, порядок не важен, повтор ничего не меняет', () => {
    const a = rec({ id: 'day:1', type: 'day', updatedAt: 5, deviceId: 'a', data: { mode: 'fog', fu: { mode: 5 } } })
    const b = rec({ id: 'day:1', type: 'day', updatedAt: 7, deviceId: 'b', data: { scroll: true, good: 'Созвон', fu: { scroll: 7, good: 7 } } })
    const ab = mergeRec(a, b)
    expect(ab.data).toEqual({ mode: 'fog', scroll: true, good: 'Созвон', fu: { mode: 5, scroll: 7, good: 7 } })
    expect(mergeRec(b, a)).toEqual(ab)
    expect(mergeRec(ab, a)).toEqual(ab)
    expect(mergeRec(ab, ab)).toEqual(ab)
  })
  it('на одном поле побеждает более позднее изменение', () => {
    const a = rec({ id: 'day:1', type: 'day', updatedAt: 9, deviceId: 'a', data: { mode: 'fog', fu: { mode: 9 } } })
    const b = rec({ id: 'day:1', type: 'day', updatedAt: 7, deviceId: 'b', data: { mode: 'full', fu: { mode: 3 } } })
    expect((mergeRec(b, a).data as { mode: string }).mode).toBe('fog')
  })
})

function snap(over: Partial<Snapshot>): Snapshot {
  return { settings: { seed: 's', created: MON }, habits: [], marks: [], tasks: [], days: new Map(), weeks: [], urges: [], ...over }
}

describe('мир', () => {
  it('бонус за возвращение после пропущенного дня и не чаще раза в неделю', () => {
    const h = { id: 'h', data: daily() }
    const marks = [MON, addDays(MON, 2), addDays(MON, 4)].map((date) => ({ habitId: 'h', date, kind: 'min' as const }))
    const w = computeWorld(snap({ habits: [h], marks }), addDays(MON, 4), 10)
    expect(w.light.get(addDays(MON, 2))?.returnBonus).toBe(30)
    expect(w.light.get(addDays(MON, 4))?.returnBonus).toBe(0)
  })
  it('без планов вчера нет бонуса', () => {
    const tasks = [{ id: 't', data: { title: 'a', date: addDays(MON, 3), done: true, doneDate: addDays(MON, 3), created: MON } }]
    const w = computeWorld(snap({ tasks }), addDays(MON, 3), 10)
    expect(w.light.get(addDays(MON, 3))?.returnBonus).toBe(0)
    expect(w.total).toBe(10)
  })
  it('свет не зависит от порядка записей', () => {
    const h = { id: 'h', data: daily() }
    const marks = [0, 1, 3, 4, 6].map((i) => ({ habitId: 'h', date: addDays(MON, i), kind: 'full' as const }))
    const a = computeWorld(snap({ habits: [h], marks }), addDays(MON, 8), 10)
    const b = computeWorld(snap({ habits: [h], marks: [...marks].reverse() }), addDays(MON, 8), 10)
    expect(a.total).toBe(b.total)
    expect(a.habits.get('h')?.strength).toBe(b.habits.get('h')?.strength)
  })
  it('неистраченные щиты дают свет в конце недели', () => {
    const h = { id: 'h', data: daily() }
    const marks = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ habitId: 'h', date: addDays(MON, i), kind: 'min' as const }))
    const w = computeWorld(snap({ habits: [h], marks }), addDays(MON, 7), 10)
    expect(w.light.get(addDays(MON, 6))?.shields).toBe(10)
  })
  it('находка гарантирована на восьмой активный день подряд', () => {
    const tasks = Array.from({ length: 16 }, (_, i) => ({ id: `t${i}`, data: { title: 't', date: null, done: true, doneDate: addDays(MON, i), created: MON } }))
    const w = computeWorld(snap({ tasks }), addDays(MON, 15), 10)
    expect(w.finds.length).toBeGreaterThanOrEqual(2)
  })
})

describe('тень', () => {
  it('шкала появляется после пяти записей', () => {
    const u = (outcome?: 'passed' | 'slipped'): UrgeData => ({ shadowId: 's', date: MON, time: 0, outcome })
    const sh = { name: 'Лента', created: MON }
    expect(shadowStats(sh, [u('passed'), u('passed'), u('slipped'), u()], MON).clarity).toBeNull()
    expect(shadowStats(sh, [u('passed'), u('passed'), u('slipped'), u(), u('passed')], MON).clarity).toBeCloseTo(0.75)
  })
})
