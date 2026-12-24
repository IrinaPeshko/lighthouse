import { BALANCE } from './balance'
import { addDays, diffDays, type LocalDate } from './dates'
import type { ShadowData, UrgeData } from './types'

const S = BALANCE.shadow

export interface ShadowStats {
  /** Доля пережитых эпизодов тяги за 14 дней, 0..1; null — пока мало записей. */
  clarity: number | null
  records: number
  phase: 'scout' | 'plan'
  scoutDaysLeft: number
  daysSinceSlip: number | null
  topSignals: { place: [string, number][]; feeling: [string, number][]; before: [string, number][] }
}

function top(values: (string | undefined)[]): [string, number][] {
  const m = new Map<string, number>()
  for (const v of values) if (v) m.set(v, (m.get(v) ?? 0) + 1)
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
}

export function shadowStats(sh: ShadowData, urges: UrgeData[], today: LocalDate): ShadowStats {
  const recent = urges.filter((u) => u.date > addDays(today, -S.windowDays))
  const known = recent.filter((u) => u.outcome)
  const passed = known.filter((u) => u.outcome === 'passed').length
  const slips = urges.filter((u) => u.outcome === 'slipped').map((u) => u.date).sort()
  const lastSlip = slips.at(-1)
  return {
    clarity: urges.length >= S.minRecords && known.length > 0 ? passed / known.length : null,
    records: urges.length,
    phase: sh.planDate ? 'plan' : 'scout',
    scoutDaysLeft: Math.max(0, S.scoutDays - diffDays(today, sh.created)),
    daysSinceSlip: lastSlip ? diffDays(today, lastSlip) : null,
    topSignals: { place: top(urges.map((u) => u.place)), feeling: top(urges.map((u) => u.feeling)), before: top(urges.map((u) => u.before)) },
  }
}

const RISKY = /алкогол|выпив|пив[оа]|вин[оа]|водк|снотворн|успокоит|транквил|опиоид|опиат|наркот|таблетк|феназепам|бензодиаз|трамадол|кодеин/i
export const isRiskySubstance = (text: string) => RISKY.test(text)

const BODY_GOAL = /похуд|сброс\w* \d|вес[ае]?\b|килограм|\bкг\b|голода|диет|не есть|калори/i
export const isBodyWeightGoal = (text: string) => BODY_GOAL.test(text)
