import { FIELD_MERGE_TYPES, type FieldTimes, type Rec } from './types'

/** Кто новее: больший updatedAt, при равенстве больший deviceId. */
export function newer(a: Rec, b: Rec): Rec {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b
  return a.deviceId >= b.deviceId ? a : b
}

type Fielded = Record<string, unknown> & { fu?: FieldTimes }

/**
 * Слияние двух версий одной записи. Коммутативно, ассоциативно и идемпотентно,
 * поэтому порядок прихода и повторная отправка ничего не меняют.
 */
export function mergeRec(a: Rec, b: Rec): Rec {
  const win = newer(a, b)
  if (!FIELD_MERGE_TYPES.includes(win.type)) return win
  const da = (a.data ?? {}) as Fielded
  const db = (b.data ?? {}) as Fielded
  const fa = da.fu ?? {}
  const fb = db.fu ?? {}
  const keys = new Set([...Object.keys(da), ...Object.keys(db)].filter((k) => k !== 'fu'))
  const data: Fielded = {}
  const fu: FieldTimes = {}
  for (const k of keys) {
    const ta = fa[k] ?? (k in da ? 0 : -1)
    const tb = fb[k] ?? (k in db ? 0 : -1)
    const fromA = ta !== tb ? ta > tb : win === a ? true : !(k in db)
    const src = fromA ? da : db
    if (k in src && src[k] !== undefined) data[k] = src[k]
    const t = Math.max(ta, tb)
    if (t > 0) fu[k] = t
  }
  data.fu = fu
  return { ...win, data }
}
