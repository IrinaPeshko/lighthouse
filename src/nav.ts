import { useSyncExternalStore } from 'react'

export type Tab = 'today' | 'calendar' | 'map' | 'garden' | 'shadows' | 'journal'

export type Sheet =
  | { kind: 'inbox' }
  | { kind: 'entry'; id: string }
  | { kind: 'sort' }
  | { kind: 'task'; id?: string; main?: boolean; date?: string | null; goalId?: string }
  | { kind: 'habit'; id?: string }
  | { kind: 'habitCard'; id: string }
  | { kind: 'goal' }
  | { kind: 'island'; id: string }
  | { kind: 'shadow'; id?: string; plan?: boolean }
  | { kind: 'urge'; shadowId: string }
  | { kind: 'slip'; shadowId: string; urgeId?: string }
  | { kind: 'evening' }
  | { kind: 'leftovers' }
  | { kind: 'helper'; taskId?: string }
  | { kind: 'week' }
  | { kind: 'settings' }
  | { kind: 'diary'; n: number }
  | { kind: 'pause'; what: 'goal' | 'habit'; then: Sheet }

export type Overlay = { kind: 'focus'; taskId?: string; minutes: number } | { kind: 'wave'; shadowId: string }

export interface Toast { text: string; action?: { label: string; run: () => void } }
interface NavState { tab: Tab; sheet: Sheet | null; overlay: Overlay | null; toast: Toast | null; calendarDate: string | null }

let state: NavState = { tab: 'today', sheet: null, overlay: null, toast: null, calendarDate: null }
const listeners = new Set<() => void>()
let toastTimer: number | undefined

function set(part: Partial<NavState>) {
  state = { ...state, ...part }
  for (const l of listeners) l()
}

export const nav = {
  tab: (tab: Tab) => {
    set({ tab, sheet: null })
    window.scrollTo({ top: 0 })
  },
  /** Открыть календарь на нужном дне. */
  calendar: (date: string | null = null) => {
    set({ tab: 'calendar', sheet: null, calendarDate: date })
    window.scrollTo({ top: 0 })
  },
  open: (sheet: Sheet) => set({ sheet }),
  close: () => set({ sheet: null }),
  overlay: (overlay: Overlay | null) => set({ overlay, sheet: null }),
  toast: (text: string, action?: Toast['action']) => {
    clearTimeout(toastTimer)
    set({ toast: { text, action } })
    toastTimer = window.setTimeout(() => set({ toast: null }), action ? 6000 : 3200)
  },
  hideToast: () => {
    clearTimeout(toastTimer)
    set({ toast: null })
  },
}

export function useNav(): NavState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}
