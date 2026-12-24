import { useSyncExternalStore } from 'react'
import { PRIVATE_TYPES, type Rec } from '../../shared/domain/types'
import type { SyncResponse } from '../../shared/schema/records'
import { settings, Store } from '../db/store'

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'offline' | 'error'
interface SyncState { status: SyncStatus; email?: string; last?: number; error?: string }

let state: SyncState = { status: 'off' }
const listeners = new Set<() => void>()
let timer: number | undefined
let running: Promise<void> | undefined

function set(part: Partial<SyncState>) {
  state = { ...state, ...part }
  for (const l of listeners) l()
}

export function useSync(): SyncState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

async function api<T>(path: string, body?: unknown): Promise<{ ok: boolean; status: number; data?: T }> {
  const res = await fetch(`/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  })
  let data: T | undefined
  try {
    data = (await res.json()) as T
  } catch {
    data = undefined
  }
  return { ok: res.ok, status: res.status, data }
}

const canLeave = (r: Rec) => !PRIVATE_TYPES.includes(r.type) || !!settings()?.shadowSync

export const Sync = {
  async init() {
    const email = await Store.getMeta<string>('account')
    if (email) set({ status: navigator.onLine ? 'idle' : 'offline', email })
    Store.setOnChange(() => Sync.soon())
    window.addEventListener('online', () => void Sync.now())
    window.addEventListener('offline', () => state.email && set({ status: 'offline' }))
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void Sync.now())
    void Sync.now()
  },

  soon() {
    if (!state.email) return
    clearTimeout(timer)
    timer = window.setTimeout(() => void Sync.now(), 2000)
  },

  now(): Promise<void> {
    running ??= run().finally(() => (running = undefined))
    return running
  },

  async requestCode(email: string): Promise<boolean> {
    const r = await api('auth/request', { email })
    return r.ok
  },

  async verify(email: string, code: string): Promise<'ok' | 'wrong' | 'error'> {
    const r = await api<{ email: string }>('auth/verify', { email, code })
    if (r.status === 400 || r.status === 401 || r.status === 429) return 'wrong'
    if (!r.ok) return 'error'
    await Store.setMeta('account', email)
    await Store.setMeta('rev', 0)
    // Первый вход: всё локальное отправляется и объединяется с серверным, ничего не заменяется.
    await Store.markAllDirty()
    set({ email, status: 'idle', error: undefined })
    await Sync.now()
    return 'ok'
  },

  async logout() {
    await api('auth/logout', {}).catch(() => undefined)
    await Store.setMeta('account', null)
    set({ status: 'off', email: undefined })
  },

  async wipeServer(): Promise<boolean> {
    if (!state.email) return true
    const r = await api('data/delete', {}).catch(() => undefined)
    return !!r?.ok
  },
}

async function run() {
  if (!state.email) return
  if (!navigator.onLine) return set({ status: 'offline' })
  set({ status: 'syncing' })
  try {
    const sent = Store.dirtyRecords().filter(canLeave)
    const since = (await Store.getMeta<number>('rev')) ?? 0
    const r = await api<SyncResponse>('sync', { since, records: sent, shadowSync: !!settings()?.shadowSync })
    if (r.status === 401) {
      await Store.setMeta('account', null)
      return set({ status: 'off', email: undefined, error: 'Сессия закончилась. Войдите снова.' })
    }
    if (!r.ok || !r.data) throw new Error(String(r.status))
    await Store.acknowledge(sent)
    await Store.merge(r.data.records)
    await Store.setMeta('rev', r.data.rev)
    set({ status: 'idle', last: Date.now(), error: undefined })
    if (Store.dirtyRecords().some(canLeave)) Sync.soon()
  } catch {
    set({ status: navigator.onLine ? 'error' : 'offline' })
  }
}
