import type { LocalDate } from './dates'
import type { RemindSettings } from './reminders'
import type { FirstPath } from './unlock'

export const REC_TYPES = [
  'settings', 'habit', 'mark', 'task', 'thought', 'goal', 'day', 'week', 'shadow', 'urge', 'focus', 'autoRating',
] as const
export type RecType = (typeof REC_TYPES)[number]

/** Записи, которые без отдельного согласия не покидают устройство. */
export const PRIVATE_TYPES: readonly RecType[] = ['shadow', 'urge']

/** Типы, которые сливаются по полям: разные поля с двух устройств сохраняются оба. */
export const FIELD_MERGE_TYPES: readonly RecType[] = ['day', 'settings']

export interface Rec<T = unknown> {
  id: string
  type: RecType
  data: T
  updatedAt: number
  deviceId: string
  deletedAt: number | null
}

export type FieldTimes = Record<string, number>

export interface SettingsData {
  dayStartHour: number
  sound: boolean
  seed: string
  created: LocalDate
  shadowSync: boolean
  onboarded: boolean
  /** Напоминания и часовой пояс, по которому их считает сервер. */
  remind?: RemindSettings
  tz?: string
  /** Разделы, открытые вручную раньше срока, и выбор на первом входе. */
  unlocked?: string[]
  firstPath?: FirstPath
  /** Начало текущего сезона; по умолчанию — дата начала игры. */
  seasonStart?: LocalDate
  /** Сколько сезонов прошло до seasonStart. */
  seasonN?: number
  seaSound?: boolean
  /** Ракушки включены (по умолчанию да). */
  shells?: boolean
  fu?: FieldTimes
}

export interface Schedule { from: LocalDate; days: number[] }

export interface HabitData {
  name: string
  anchor: string
  mini: string
  full?: string
  env?: string
  why?: string
  created: LocalDate
  schedule: Schedule[]
  pauses?: { from: LocalDate; to?: LocalDate }[]
  released?: LocalDate
  /** Якорь — другая привычка: эта запланирована в те дни, когда та действительно была. */
  after?: string
  /** С какого дня действует привязка; раньше — собственное расписание. */
  afterFrom?: LocalDate
}

export type MarkKind = 'min' | 'full'
export interface MarkData { habitId: string; date: LocalDate; kind: MarkKind }

export interface TaskData {
  title: string
  firstMove?: string
  companion?: string
  date: LocalDate | null
  main?: boolean
  time?: string
  done?: boolean
  doneDate?: LocalDate
  goalId?: string
  chapter?: number
  later?: boolean
  created: LocalDate
}

export type ThoughtLane = 'hold' | 'shell' | 'occasion' | 'someday'
export type ThoughtStatus = 'open' | 'done' | 'released'

/** Мысль Трюма или ракушка. Старые записи без новых полей — открытые мысли Трюма. */
export interface ThoughtData {
  text: string
  created: LocalDate
  status?: ThoughtStatus
  lane?: ThoughtLane
  /** С какого дня видна на «Сегодня». */
  shownFrom?: LocalDate
  /** Случай без даты: «когда будет свободный вечер». */
  occasion?: string
  /** Когда сделана или отпущена. */
  closedOn?: LocalDate
}

export type GoalStatus = 'active' | 'horizon' | 'done' | 'released'
export interface GoalData {
  wish: string
  outcome: string
  obstacle: string
  planIf: string
  planThen: string
  status: GoalStatus
  created: LocalDate
  chapters: string[]
  doneDate?: LocalDate
  askedQuiet?: LocalDate
}

export type DayMode = 'full' | 'normal' | 'fog'
export interface DayData {
  mode?: DayMode
  morning?: boolean
  scroll?: boolean
  good?: string
  headFree?: number
  fu?: FieldTimes
}

export interface WeekData { date: LocalDate; helped?: string; change?: string; next?: string }

export interface ShadowData {
  name: string
  why?: string
  created: LocalDate
  planDate?: LocalDate
  subIf?: string
  subThen?: string
  barrier?: string
  target?: 'reduce' | 'quit'
  limit?: string
  risky?: boolean
  released?: LocalDate
}

export interface UrgeData {
  shadowId: string
  date: LocalDate
  time: number
  place?: string
  feeling?: string
  before?: string
  outcome?: 'passed' | 'slipped'
  wave?: boolean
  signal?: string
  change?: string
}

export interface FocusData { date: LocalDate; minutes: number; taskId?: string }
export interface AutoRatingData { habitId: string; date: LocalDate; value: number }

export const markId = (habitId: string, date: LocalDate) => `mark:${habitId}:${date}`
export const dayId = (date: LocalDate) => `day:${date}`
export const weekId = (isoWeekKey: string) => `week:${isoWeekKey}`
export const SETTINGS_ID = 'settings'
