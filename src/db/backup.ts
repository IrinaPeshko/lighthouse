import { addDays, type LocalDate } from '../../shared/domain/dates'
import { dayId, markId, SETTINGS_ID, type Rec } from '../../shared/domain/types'
import { backupSchema, recSchema } from '../../shared/schema/records'
import { Store, todayDate } from './store'

export function exportBackup(): string {
  return JSON.stringify({ app: 'mayak', version: 1, exportedAt: Date.now(), records: Store.raw() }, null, 1)
}

export function downloadBackup() {
  const blob = new Blob([exportBackup()], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `mayak-${todayDate()}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

type Legacy = Record<string, unknown> & { id?: string; k?: string; u?: number; del?: boolean }

const str = (v: unknown) => (typeof v === 'string' ? v : v === undefined || v === null ? '' : String(v))
const isDate = (v: unknown): v is LocalDate => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

/** Копия из прежней версии игры (документы с полем k). Переносится всё, что удаётся сопоставить. */
function fromLegacy(docs: Legacy[], deviceId: string): Rec[] {
  const out: Rec[] = []
  const today = todayDate()
  const rec = (id: string, type: Rec['type'], data: Record<string, unknown>, u?: number): Rec => ({ id, type, data, updatedAt: u ?? Date.now(), deviceId, deletedAt: null })
  const days = docs.filter((d) => d.k === 'd' && !d.del)
  const first = days.map((d) => str(d.d) || str(d.id).slice(1)).filter(isDate).sort()[0] ?? today
  for (const d of docs) {
    if (d.del || !d.id) continue
    const id = `old-${d.id}`
    if (d.k === 'h') {
      const days = Array.isArray(d.days) && d.days.length ? (d.days as number[]).map((x) => (x + 6) % 7) : [0, 1, 2, 3, 4, 5, 6]
      const created = isDate(d.from) ? d.from : first
      out.push(rec(id, 'habit', { name: str(d.n) || 'Привычка', anchor: str(d.a) || 'В течение дня', mini: str(d.mini) || str(d.n), full: str(d.full) || undefined, why: str(d.joy) || undefined, created, schedule: [{ from: created, days }], released: d.off ? today : undefined }, d.u))
    } else if (d.k === 'g') {
      const steps = Array.isArray(d.steps) ? (d.steps as Legacy[]) : []
      out.push(rec(id, 'goal', { wish: str(d.n), outcome: str(d.why) || str(d.n), obstacle: str(d.obs), planIf: str(d.obs) || 'Не хочется', planThen: str(d.plan) || 'Сделаю один шаг', status: d.done ? 'done' : 'active', created: first, chapters: ['Первая глава'] }, d.u))
      steps.forEach((s, i) => out.push(rec(`${id}-s${i}`, 'task', { title: str(s.n), date: null, goalId: id, chapter: 1, done: !!s.done, doneDate: isDate(s.dd) ? s.dd : undefined, created: first }, d.u)))
    } else if (d.k === 't') {
      const date = isDate(d.day) ? d.day : null
      out.push(rec(id, 'task', { title: str(d.n), date, main: !!d.main, done: !!d.done, doneDate: isDate(d.doneDay) ? d.doneDay : undefined, later: !!d.later, created: date ?? first }, d.u))
    } else if (d.k === 'q') {
      out.push(rec(id, 'shadow', { name: str(d.n), why: str(d.why) || undefined, created: isDate(d.from) ? d.from : first, planDate: d.sub ? first : undefined, subIf: str(d.trig) || undefined, subThen: str(d.sub) || undefined, barrier: str(d.env) || undefined }, d.u))
    } else if (d.k === 'd') {
      const date = isDate(d.d) ? d.d : str(d.id).slice(1)
      if (!isDate(date)) continue
      out.push(rec(dayId(date), 'day', { mode: d.low ? 'fog' : undefined, good: str(d.good) || undefined, scroll: !!(d.ev && typeof d.ev === 'object' && 'eve' in d.ev) || undefined }, d.u))
      for (const key of Object.keys((d.ev as object) ?? {})) {
        const m = /^h:(.+?)(?::(full|mini|min))?$/.exec(key)
        if (m?.[1]) out.push(rec(markId(`old-${m[1]}`, date), 'mark', { habitId: `old-${m[1]}`, date, kind: m[2] === 'full' ? 'full' : 'min' }, d.u))
      }
    } else if (d.k === 'w') {
      const date = isDate(d.d) ? d.d : addDays(today, -1)
      out.push(rec(`old-${d.id}`, 'week', { date, helped: str(d.ok) || undefined, change: str(d.bad) || undefined, next: str(d.one) || undefined }, d.u))
    }
  }
  return out
}

function findDocs(v: unknown): Legacy[] | null {
  if (Array.isArray(v) && v.some((x) => x && typeof x === 'object' && 'k' in x)) return v as Legacy[]
  if (v && typeof v === 'object') {
    for (const val of Object.values(v)) {
      const found = findDocs(val)
      if (found) return found
    }
  }
  return null
}

/** Разобрать копию: новую или из прежней игры. Записи сливаются с текущими, а не заменяют их. */
export function parseBackup(text: string): { records: Rec[]; legacy: boolean } {
  const json = JSON.parse(text) as unknown
  const modern = backupSchema.safeParse(json)
  if (modern.success) return { records: modern.data.records as Rec[], legacy: false }
  if (Array.isArray(json) && json.every((r) => recSchema.safeParse(r).success)) return { records: json as Rec[], legacy: false }
  const docs = findDocs(json)
  if (!docs) throw new Error('Не похоже на копию Маяка')
  return { records: fromLegacy(docs, Store.deviceId), legacy: true }
}

export async function importBackup(text: string): Promise<{ count: number; legacy: boolean }> {
  const { records, legacy } = parseBackup(text)
  const count = await Store.merge(records.filter((r) => r.id !== SETTINGS_ID || !Store.get(SETTINGS_ID)), true)
  return { count, legacy }
}
