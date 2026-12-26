import { describe, expect, it } from 'vitest'
import { addDays, localDateOf } from './dates'
import { driftedIds, importantTaskId, shellState, todayShells, type ThoughtRef } from './shells'
import type { ThoughtData } from './types'
import { computeWorld, type Snapshot } from './world'

const shell = (shownFrom: string, extra: Partial<ThoughtData> = {}): ThoughtData => ({ text: 'Помыть голову', created: shownFrom, status: 'open', lane: 'shell', shownFrom, ...extra })

describe('ракушки', () => {
  it('видна три дня, на четвёртый — унесло течением', () => {
    const t = shell('2026-12-10')
    expect(['2026-12-10', '2026-12-11', '2026-12-12'].map((d) => shellState(t, d))).toEqual(['visible', 'visible', 'visible'])
    expect(shellState(t, '2026-12-13')).toBe('drifted')
    expect(shellState(t, '2026-12-09')).toBe('upcoming')
  })
  it('запись в 01:30 относится к предыдущему дню', () => {
    const from = localDateOf(new Date(2026, 11, 11, 1, 30), 4)
    expect(from).toBe('2026-12-10')
    expect(shellState(shell(from), '2026-12-13')).toBe('drifted')
  })
  it('срок через конец месяца, года и летнее время', () => {
    expect(shellState(shell('2026-01-30'), '2026-02-01')).toBe('visible')
    expect(shellState(shell('2026-01-30'), '2026-02-02')).toBe('drifted')
    expect(shellState(shell('2026-12-30'), '2027-01-01')).toBe('visible')
    expect(shellState(shell('2026-12-30'), '2027-01-02')).toBe('drifted')
    expect(shellState(shell('2026-03-28'), '2026-03-30')).toBe('visible')
    expect(shellState(shell('2026-03-28'), '2026-03-31')).toBe('drifted')
  })
  it('на «Сегодня» не больше пяти: сначала по случаю, потом новые раньше старых', () => {
    const today = '2026-12-12'
    const items: ThoughtRef[] = [
      { id: 'a', data: shell('2026-12-10') },
      { id: 'b', data: shell('2026-12-12') },
      { id: 'c', data: shell('2026-12-11') },
      { id: 'o', data: shell('2026-12-11', { lane: 'occasion', occasion: undefined }) },
      { id: 'd', data: shell('2026-12-12') },
      { id: 'e', data: shell('2026-12-12') },
      { id: 'old', data: shell('2026-12-01') },
    ]
    const r = todayShells(items, today)
    expect(r.shown.map((x) => x.id)).toEqual(['o', 'e', 'd', 'b', 'c'])
    expect(r.more).toBe(true)
  })
  it('«Отпустить всё» трогает только унесённое течением', () => {
    const today = '2026-12-20'
    const items: ThoughtRef[] = [
      { id: 'drift', data: shell('2026-12-10') },
      { id: 'someday', data: { text: 'x', created: '2026-12-01', lane: 'someday' } },
      { id: 'future', data: shell('2026-12-25', { lane: 'occasion' }) },
      { id: 'nodate', data: { text: 'x', created: '2026-12-01', lane: 'occasion', occasion: 'свободный вечер' } },
      { id: 'hold', data: { text: 'старая мысль', created: '2026-11-01' } },
      { id: 'done', data: shell('2026-12-10', { status: 'done' }) },
    ]
    expect(driftedIds(items, today)).toEqual(['drift'])
  })
  it('старая запись без новых полей — обычная мысль Трюма', () => {
    expect(shellState({ text: 'Позвонить маме', created: '2026-12-01' }, '2026-12-26')).toBe('hold')
  })
  it('отпущенное можно вернуть 30 дней', () => {
    const t = shell('2026-12-01', { status: 'released', closedOn: '2026-12-01' })
    expect(shellState(t, addDays('2026-12-01', 30))).toBe('released')
    expect(shellState(t, addDays('2026-12-01', 31))).toBe('expired')
  })
  it('«Важно не забыть» даёт один и тот же id дела', () => {
    expect(importantTaskId('t1')).toBe(importantTaskId('t1'))
  })
  it('ракушки не дают свет и бонус за возвращение: в расчёт мира они не входят', () => {
    const snap: Snapshot = { settings: { seed: 's', created: '2026-12-01' }, habits: [], marks: [], tasks: [], days: new Map(), weeks: [], urges: [] }
    const w = computeWorld(snap, '2026-12-12', 10)
    expect(w.total).toBe(0)
    expect(w.activeDays).toEqual([])
  })
})
