import { useEffect, useState } from 'react'

export interface PushStatus { devices: number; state: { kind: string; ignored: number; paused: number }[]; ready: boolean }

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && 'ontouchend' in document)

export function pushSupport(): 'ok' | 'install' | 'no' {
  if (isIos() && !isStandalone()) return 'install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'no'
  return 'ok'
}

async function post(path: string, body: unknown) {
  return fetch(`/api/push/${path}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
}

async function registration(): Promise<ServiceWorkerRegistration | undefined> {
  return navigator.serviceWorker?.getRegistration()
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  return (await (await registration())?.pushManager.getSubscription()) ?? null
}

/** Разрешение спрашивается только по нажатию кнопки. */
export async function subscribe(): Promise<'ok' | 'denied' | 'nokey' | 'error'> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return 'denied'
  const { key } = (await (await fetch('/api/push/key')).json()) as { key: string | null }
  if (!key) return 'nokey'
  const reg = await registration()
  if (!reg) return 'error'
  const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (key.length % 4)) % 4)), (c) => c.charCodeAt(0))
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }))
  const res = await post('subscribe', sub.toJSON())
  return res.ok ? 'ok' : 'error'
}

export async function unsubscribe(): Promise<void> {
  const sub = await currentSubscription()
  if (!sub) return
  await post('unsubscribe', { endpoint: sub.endpoint }).catch(() => undefined)
  await sub.unsubscribe()
}

export const sendTestPush = () => post('test', {})
export const resetKind = (kind: string) => post('reset', { kind })

export function usePushStatus(enabled: boolean): [PushStatus | null, () => void] {
  const [status, setStatus] = useState<PushStatus | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!enabled || !navigator.onLine) return
    let alive = true
    fetch('/api/push/status', { credentials: 'same-origin' })
      .then((r) => (r.ok ? (r.json() as Promise<PushStatus>) : null))
      .then((s) => alive && setStatus(s))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [enabled, tick])
  return [status, () => setTick((t) => t + 1)]
}
