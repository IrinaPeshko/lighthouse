import { describe, expect, it } from 'vitest'
import type { Rec } from '../shared/domain/types'
import { applyBatch, type Stored } from './syncCore'

const rec = (over: Partial<Rec>): Rec => ({ id: 'a', type: 'task', data: { title: 'x' }, updatedAt: 10, deviceId: 'd1', deletedAt: null, ...over })

describe('сервер: применение пакета', () => {
  it('повторная отправка ничего не меняет', () => {
    const first = applyBatch(new Map(), [rec({})], 0, 1000, false)
    expect(first.rev).toBe(1)
    const existing = new Map<string, Stored>(first.changed.map((s) => [s.id, s]))
    const again = applyBatch(existing, [rec({})], first.rev, 1000, false)
    expect(again.changed).toHaveLength(0)
    expect(again.rev).toBe(1)
  })
  it('старая версия не перетирает новую', () => {
    const existing = new Map<string, Stored>([['a', { ...rec({ updatedAt: 20 }), rev: 3 }]])
    expect(applyBatch(existing, [rec({ updatedAt: 15 })], 3, 1000, false).changed).toHaveLength(0)
  })
  it('время из будущего ограничивается временем сервера', () => {
    const r = applyBatch(new Map(), [rec({ updatedAt: 99999 })], 0, 1000, false)
    expect(r.changed[0]?.updatedAt).toBe(1000)
  })
  it('Тени без согласия не принимаются', () => {
    const r = applyBatch(new Map(), [rec({ type: 'shadow' }), rec({ id: 'u', type: 'urge' })], 0, 1000, false)
    expect(r.changed).toHaveLength(0)
    expect(r.rejected).toBe(2)
    expect(applyBatch(new Map(), [rec({ type: 'shadow' })], 0, 1000, true).changed).toHaveLength(1)
  })
  it('разные отметки с двух устройств сохраняются обе', () => {
    const phone = rec({ id: 'mark:h1:2026-12-24', type: 'mark', data: { habitId: 'h1', date: '2026-12-24', kind: 'min' }, deviceId: 'phone' })
    const pc = rec({ id: 'mark:h2:2026-12-24', type: 'mark', data: { habitId: 'h2', date: '2026-12-24', kind: 'full' }, deviceId: 'pc' })
    const a = applyBatch(new Map(), [phone], 0, 1000, false)
    const existing = new Map<string, Stored>(a.changed.map((s) => [s.id, s]))
    const b = applyBatch(existing, [pc], a.rev, 1000, false)
    expect(a.changed.length + b.changed.length).toBe(2)
  })
})
