import { useSyncExternalStore } from 'react'
import { localDateOf, type LocalDate } from '../../shared/domain/dates'
import { mergeRec } from '../../shared/domain/merge'
import { FIELD_MERGE_TYPES, SETTINGS_ID, type FieldTimes, type Rec, type RecType, type SettingsData } from '../../shared/domain/types'
import * as idb from './idb'

const records = new Map<string, Rec>()
const listeners = new Set<() => void>()
let dirty = new Set<string>()
let version = 0
let deviceId = ''
let lastStamp = 0
let persistent = true
let onChange: (() => void) | undefined

const rid = () => crypto.randomUUID()

function notify() {
  version++
  for (const l of listeners) l()
}

/** Монотонное время изменения: две правки подряд на одном устройстве не получат одну метку. */
function stamp(): number {
  lastStamp = Math.max(Date.now(), lastStamp + 1)
  return lastStamp
}

export const Store = {
  async load(): Promise<void> {
    const db = await idb.openDb()
    persistent = !!db
    for (const r of await idb.readAll<Rec>('records')) records.set(r.id, r)
    dirty = new Set((await idb.getMeta<string[]>('dirty')) ?? [])
    deviceId = (await idb.getMeta<string>('deviceId')) ?? ''
    if (!deviceId) {
      deviceId = rid().slice(0, 12)
      await idb.write([], { deviceId })
    }
    notify()
  },

  get persistent() {
    return persistent
  },
  get deviceId() {
    return deviceId
  },

  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
  version: () => version,
  setOnChange(fn: () => void) {
    onChange = fn
  },

  get<T>(id: string): Rec<T> | undefined {
    const r = records.get(id)
    return r && !r.deletedAt ? (r as Rec<T>) : undefined
  },

  all<T>(type: RecType): Rec<T>[] {
    const out: Rec<T>[] = []
    for (const r of records.values()) if (r.type === type && !r.deletedAt) out.push(r as Rec<T>)
    return out
  },

  raw(): Rec[] {
    return [...records.values()]
  },

  /**
   * Создать или заменить запись целиком. Для дней и настроек меняются только переданные поля.
   * weak — значения по умолчанию: при слиянии уступают любым настоящим.
   */
  async put<T extends object>(type: RecType, data: T, id: string = rid(), weak = false): Promise<string> {
    const now = weak ? 1 : stamp()
    const prev = records.get(id)
    let next: object = data
    if (FIELD_MERGE_TYPES.includes(type)) {
      const base = prev && !prev.deletedAt ? (prev.data as Record<string, unknown>) : {}
      const fu: FieldTimes = { ...((base.fu as FieldTimes | undefined) ?? {}) }
      for (const k of Object.keys(data)) fu[k] = now
      next = { ...base, ...data, fu }
    }
    await save({ id, type, data: next, updatedAt: now, deviceId, deletedAt: null })
    return id
  },

  /** Изменить часть полей существующей записи. */
  async patch<T extends object>(id: string, part: Partial<T>): Promise<void> {
    const prev = records.get(id)
    if (!prev) return
    if (FIELD_MERGE_TYPES.includes(prev.type)) {
      await Store.put(prev.type, part, id)
      return
    }
    await save({ ...prev, data: { ...(prev.data as object), ...part }, updatedAt: stamp(), deviceId, deletedAt: null })
  },

  /** Несколько записей одной транзакцией: например, закрыть мысль и создать из неё дело. */
  async batch(ops: ({ put: RecType; id: string; data: object } | { patch: string; part: object })[]): Promise<void> {
    const out: Rec[] = []
    for (const op of ops) {
      const now = stamp()
      if ('put' in op) out.push({ id: op.id, type: op.put, data: op.data, updatedAt: now, deviceId, deletedAt: null })
      else {
        const prev = records.get(op.patch)
        if (prev) out.push({ ...prev, data: { ...(prev.data as object), ...op.part }, updatedAt: now, deviceId, deletedAt: null })
      }
    }
    for (const r of out) {
      records.set(r.id, r)
      dirty.add(r.id)
    }
    notify()
    await idb.write(out, { dirty: [...dirty] })
    onChange?.()
  },

  /** Мягкое удаление: иначе запись вернётся с другого устройства. */
  async remove(id: string): Promise<void> {
    const prev = records.get(id)
    if (!prev || prev.deletedAt) return
    const now = stamp()
    await save({ ...prev, updatedAt: now, deviceId, deletedAt: now })
  },

  dirtyRecords(): Rec[] {
    return [...dirty].map((id) => records.get(id)).filter((r): r is Rec => !!r)
  },

  /** Принять записи с сервера или из копии. Возвращает число изменившихся. */
  async merge(incoming: Rec[], markDirty = false): Promise<number> {
    const changed: Rec[] = []
    for (const r of incoming) {
      const prev = records.get(r.id)
      const next = prev ? mergeRec(prev, r) : r
      if (prev && JSON.stringify(prev) === JSON.stringify(next)) continue
      records.set(r.id, next)
      changed.push(next)
      if (markDirty || (prev && JSON.stringify(next) !== JSON.stringify(r))) dirty.add(r.id)
    }
    if (changed.length) {
      await idb.write(changed, { dirty: [...dirty] })
      notify()
    }
    return changed.length
  },

  /** Сервер подтвердил эти версии: убрать их из очереди, если с тех пор не было правок. */
  async acknowledge(sent: Rec[]): Promise<void> {
    for (const s of sent) {
      const cur = records.get(s.id)
      if (cur && cur.updatedAt === s.updatedAt && cur.deviceId === s.deviceId) dirty.delete(s.id)
    }
    await idb.write([], { dirty: [...dirty] })
  },

  async markAllDirty(): Promise<void> {
    dirty = new Set(records.keys())
    await idb.write([], { dirty: [...dirty] })
  },

  getMeta: idb.getMeta,
  setMeta: (key: string, value: unknown) => idb.write([], { [key]: value }),

  async wipe(): Promise<void> {
    records.clear()
    dirty.clear()
    await idb.clearAll()
    await idb.write([], { deviceId })
    notify()
  },
}

async function save(r: Rec) {
  records.set(r.id, r)
  dirty.add(r.id)
  notify()
  await idb.write([r], { dirty: [...dirty] })
  onChange?.()
}

export function useStoreVersion(): number {
  return useSyncExternalStore(Store.subscribe, Store.version)
}

export function settings(): SettingsData | undefined {
  return Store.get<SettingsData>(SETTINGS_ID)?.data
}

export function todayDate(now = new Date()): LocalDate {
  return localDateOf(now, settings()?.dayStartHour ?? 4)
}
