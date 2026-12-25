import { describe, expect, it } from 'vitest'
import { dueReminders } from './reminders'
import { nextFreshStart, seasonOf } from './seasons'
import { focusMinutes, smallTaskLimit } from './modes'
import { isUnlocked, unlockedToday } from './unlock'

describe('постепенное открытие', () => {
  it('карта открывается на четвёртый день, выбранное на первом входе — сразу', () => {
    expect(isUnlocked('map', '2026-12-01', '2026-12-03')).toBe(false)
    expect(isUnlocked('map', '2026-12-01', '2026-12-04')).toBe(true)
    expect(isUnlocked('shadows', '2026-12-01', '2026-12-01', [], 'stop')).toBe(true)
    expect(isUnlocked('focus', '2026-12-01', '2026-12-01', ['focus'])).toBe(true)
    expect(unlockedToday('2026-12-01', '2026-12-06')).toEqual(['shadows'])
  })
})

describe('сезоны', () => {
  it('10 недель, потом следующий', () => {
    expect(seasonOf('2026-01-05', '2026-01-05')).toMatchObject({ index: 0, week: 1, daysLeft: 70 })
    expect(seasonOf('2026-01-05', '2026-03-16')).toMatchObject({ index: 1, week: 1 })
    expect(nextFreshStart('2026-12-24')).toBe('2026-12-28')
    expect(nextFreshStart('2026-12-28')).toBe('2026-12-28')
  })
})

describe('напоминания', () => {
  const base = { minutes: 9 * 60 + 5, habitsPending: true, main: null, scrollDone: false, sent: [] }
  it('приходят в окне после назначенного времени', () => {
    expect(dueReminders({ habit: '09:00' }, base)).toEqual(['habit'])
    expect(dueReminders({ habit: '09:00' }, { ...base, minutes: 8 * 60 + 59 })).toEqual([])
    expect(dueReminders({ habit: '09:00' }, { ...base, minutes: 9 * 60 + 31 })).toEqual([])
  })
  it('не приходят, если уже сделано или уже отправлено', () => {
    expect(dueReminders({ habit: '09:00' }, { ...base, habitsPending: false })).toEqual([])
    expect(dueReminders({ habit: '09:00' }, { ...base, sent: ['habit'] })).toEqual([])
    expect(dueReminders({ main: true }, { ...base, main: { time: '09:00', done: true } })).toEqual([])
    expect(dueReminders({ evening: '21:00' }, { ...base, minutes: 21 * 60, scrollDone: true })).toEqual([])
  })
  it('не больше трёх в день', () => {
    const s = { ...base, minutes: 21 * 60, main: { time: '21:00' }, sent: ['habit', 'main'] as const }
    expect(dueReminders({ habit: '21:00', main: true, evening: '21:00' }, { ...s, sent: [...s.sent] })).toEqual(['evening'])
    expect(dueReminders({ evening: '21:00' }, { ...s, sent: ['habit', 'main', 'evening'] })).toEqual([])
  })
})

describe('режим дня', () => {
  it('полный день даёт больше малых дел и длиннее фокус, туманный — короче', () => {
    expect(smallTaskLimit('normal')).toBe(3)
    expect(smallTaskLimit(undefined)).toBe(3)
    expect(smallTaskLimit('full')).toBe(5)
    expect(focusMinutes('fog')).toBe(10)
    expect(focusMinutes('normal')).toBe(25)
    expect(focusMinutes('full')).toBe(45)
  })
})
