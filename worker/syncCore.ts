import { mergeRec } from '../shared/domain/merge'
import { PRIVATE_TYPES, type Rec } from '../shared/domain/types'

export interface Stored extends Rec { rev: number }

/**
 * Применить пакет записей к тому, что уже лежит на сервере. Чистая функция:
 * повторная отправка того же пакета ничего не меняет и не увеличивает rev.
 */
export function applyBatch(
  existing: Map<string, Stored>,
  incoming: Rec[],
  rev: number,
  now: number,
  shadowSync: boolean,
): { changed: Stored[]; rev: number; rejected: number } {
  const changed = new Map<string, Stored>()
  let rejected = 0
  for (const raw of incoming) {
    if (PRIVATE_TYPES.includes(raw.type) && !shadowSync) {
      rejected++
      continue
    }
    const r: Rec = {
      ...raw,
      updatedAt: Math.min(raw.updatedAt, now),
      deletedAt: raw.deletedAt === null ? null : Math.min(raw.deletedAt, now),
    }
    const prev = changed.get(r.id) ?? existing.get(r.id)
    const prevRec: Rec | undefined = prev && { id: prev.id, type: prev.type, data: prev.data, updatedAt: prev.updatedAt, deviceId: prev.deviceId, deletedAt: prev.deletedAt }
    const next = prevRec ? mergeRec(prevRec, r) : r
    if (prevRec && JSON.stringify(prevRec) === JSON.stringify(next)) continue
    rev++
    changed.set(r.id, { ...next, rev })
  }
  return { changed: [...changed.values()], rev, rejected }
}
