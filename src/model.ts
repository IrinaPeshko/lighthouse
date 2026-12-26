import { useEffect, useMemo, useState } from 'react'
import { BALANCE } from '../shared/domain/balance'
import { addDays, diffDays, isoWeek, type LocalDate } from '../shared/domain/dates'
import { seasonOf } from '../shared/domain/seasons'
import { shadowStats } from '../shared/domain/shadow'
import { driftedIds, importantTaskId, shellState, todayShells } from '../shared/domain/shells'
import { isUnlocked, unlockedToday, type Feature } from '../shared/domain/unlock'
import {
  dayId, markId, SETTINGS_ID, weekId,
  type AutoRatingData, type DayData, type DayMode, type FocusData, type GoalData, type HabitData, type MarkData, type MarkKind, type Rec,
  type SettingsData, type ShadowData, type TaskData, type ThoughtData, type ThoughtLane, type UrgeData, type WeekData,
} from '../shared/domain/types'
import { computeWorld, type World } from '../shared/domain/world'
import { settings, Store, todayDate, useStoreVersion } from './db/store'
import { chime } from './feedback'
import { FINDS, SEASONS } from './texts/ru'

/** Сегодняшняя игровая дата; обновляется каждую минуту и при возвращении в приложение. */
export function useToday(): LocalDate {
  const [today, setToday] = useState(() => todayDate())
  useEffect(() => {
    const tick = () => setToday(todayDate())
    const id = window.setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return today
}

export function useHour(): number {
  const [h, setH] = useState(() => new Date().getHours() + new Date().getMinutes() / 60)
  useEffect(() => {
    const id = window.setInterval(() => setH(new Date().getHours() + new Date().getMinutes() / 60), 60_000)
    return () => clearInterval(id)
  }, [])
  return h
}

export interface Game {
  today: LocalDate
  settings: SettingsData
  world: World
  habits: Rec<HabitData>[]
  activeHabits: Rec<HabitData>[]
  tasks: Rec<TaskData>[]
  thoughts: Rec<ThoughtData>[]
  goals: Rec<GoalData>[]
  shadows: Rec<ShadowData>[]
  urges: Rec<UrgeData>[]
  weeks: Rec<WeekData>[]
  ratings: Rec<AutoRatingData>[]
  focus: Rec<FocusData>[]
  day: DayData
  days: Map<LocalDate, DayData>
  marksToday: Map<string, MarkKind>
  /** Отметки по дням: дата → привычка → вид. */
  marksByDate: Map<LocalDate, Map<string, MarkKind>>
}

const FALLBACK: SettingsData = { dayStartHour: 4, sound: true, seed: 'seed', created: '2026-01-01', shadowSync: false, onboarded: false }

export function useGame(): Game {
  const version = useStoreVersion()
  const today = useToday()
  return useMemo(() => {
    void version
    const st = settings() ?? FALLBACK
    const habits = Store.all<HabitData>('habit').sort((a, b) => a.data.created.localeCompare(b.data.created))
    const marks = Store.all<MarkData>('mark')
    const tasks = Store.all<TaskData>('task')
    const urges = Store.all<UrgeData>('urge')
    const weeks = Store.all<WeekData>('week')
    const days = new Map<LocalDate, DayData>()
    for (const d of Store.all<DayData>('day')) days.set(d.id.slice(4), d.data)
    const world = computeWorld(
      { settings: st, habits, marks: marks.map((m) => m.data), tasks, days, weeks: weeks.map((w) => w.data), urges: urges.map((u) => u.data) },
      today,
      FINDS.length,
    )
    const marksByDate = new Map<LocalDate, Map<string, MarkKind>>()
    for (const m of marks) {
      let byHabit = marksByDate.get(m.data.date)
      if (!byHabit) marksByDate.set(m.data.date, (byHabit = new Map()))
      byHabit.set(m.data.habitId, m.data.kind)
    }
    const marksToday = marksByDate.get(today) ?? new Map<string, MarkKind>()
    return {
      today,
      settings: st,
      world,
      habits,
      activeHabits: habits.filter((h) => !h.data.released),
      tasks,
      thoughts: Store.all<ThoughtData>('thought').sort((a, b) => a.updatedAt - b.updatedAt),
      goals: Store.all<GoalData>('goal').sort((a, b) => a.data.created.localeCompare(b.data.created)),
      shadows: Store.all<ShadowData>('shadow').sort((a, b) => a.data.created.localeCompare(b.data.created)),
      urges,
      weeks: weeks.sort((a, b) => a.data.date.localeCompare(b.data.date)),
      ratings: Store.all<AutoRatingData>('autoRating').sort((a, b) => a.data.date.localeCompare(b.data.date)),
      focus: Store.all<FocusData>('focus'),
      day: days.get(today) ?? {},
      days,
      marksToday,
      marksByDate,
    }
  }, [version, today])
}

// ——— Производные выборки ———

/** Дела одного дня: назначенные на него и сделанные в этот день. */
export function dayTasks(g: Game, date: LocalDate) {
  const list = g.tasks.filter((t) => t.data.date === date || (t.data.done && t.data.doneDate === date && t.data.date !== null))
  const main = list.find((t) => t.data.main && t.data.date === date)
  const small = list.filter((t) => t !== main).sort((a, b) => a.data.created.localeCompare(b.data.created) || a.updatedAt - b.updatedAt)
  return { main, small }
}

export const todayTasks = (g: Game) => dayTasks(g, g.today)

/** Привычки дня: в прошлом — запланированные и отмеченные, сегодня и дальше — по расписанию. */
export function dayHabits(g: Game, date: LocalDate) {
  const marks = g.marksByDate.get(date)
  return g.habits.filter((h) => h.data.created <= date && (marks?.has(h.id) || (!h.data.released || date < h.data.released) && g.world.planner.planned(h.id, date)))
}

export function plannedHabits(g: Game) {
  return g.activeHabits.filter((h) => g.world.planner.visibleToday(h.id))
}

/** Незавершённые дела прошлых дней: сами на завтра не переезжают, решаем про каждое. */
export function leftovers(g: Game) {
  return g.tasks.filter((t) => !t.data.done && t.data.date !== null && t.data.date < g.today)
}

export function inboxTasks(g: Game) {
  return g.tasks.filter((t) => !t.data.done && t.data.date === null && !t.data.goalId)
}

export function goalSteps(g: Game, goalId: string, chapter?: number) {
  return g.tasks
    .filter((t) => t.data.goalId === goalId && (chapter === undefined || t.data.chapter === chapter))
    .sort((a, b) => a.data.created.localeCompare(b.data.created) || a.updatedAt - b.updatedAt)
}

export function goalChapter(g: Game, goal: Rec<GoalData>) {
  const n = goal.data.chapters.length
  const steps = goalSteps(g, goal.id, n)
  const done = steps.filter((s) => s.data.done).length
  const lastStep = goalSteps(g, goal.id).filter((s) => s.data.doneDate).map((s) => s.data.doneDate as string).sort().at(-1)
  const quietSince = lastStep ?? goal.data.created
  const quiet =
    goal.data.status === 'active' &&
    diffDays(g.today, quietSince) >= BALANCE.goalQuietDays &&
    (!goal.data.askedQuiet || diffDays(g.today, goal.data.askedQuiet) >= BALANCE.goalQuietDays)
  return { n, title: goal.data.chapters[n - 1] ?? 'Глава 1', steps, done, left: steps.length - done, complete: steps.length > 0 && done === steps.length, quiet }
}

export function chaptersDone(g: Game): number {
  let n = 0
  for (const goal of g.goals) {
    n += Math.max(0, goal.data.chapters.length - 1)
    if (goal.data.status === 'done' || goalChapter(g, goal).complete) n++
  }
  return n
}

export function diaryUnlocked(g: Game): number {
  return Math.min(12, g.world.level.level + chaptersDone(g))
}

export function shadowInfo(g: Game, sh: Rec<ShadowData>) {
  const urges = g.urges.filter((u) => u.data.shadowId === sh.id).map((u) => u.data)
  return shadowStats(sh.data, urges, g.today)
}

/** Пауза: последний активный день был раньше позавчера, а сегодня ещё ничего не сделано. */
export function isReturning(g: Game): boolean {
  const last = g.world.lastActive
  if (!last || last === g.today) return false
  return diffDays(g.today, last) > BALANCE.pauseDays && !g.world.light.get(g.today)?.active
}

/** Открыт ли раздел: в первую неделю разделы открываются постепенно, раньше — вручную. */
export function unlocked(g: Game, f: Feature): boolean {
  return isUnlocked(f, g.settings.created, g.today, g.settings.unlocked, g.settings.firstPath)
}

export function newToday(g: Game): Feature[] {
  return unlockedToday(g.settings.created, g.today).filter((f) => !(g.settings.unlocked ?? []).includes(f))
}

export function season(g: Game) {
  const start = g.settings.seasonStart ?? g.settings.created
  const info = seasonOf(start, g.today)
  // Новый сезон назначен на понедельник: до него идёт прежний.
  const pending = g.today < start ? start : undefined
  const n = Math.max(0, (g.settings.seasonN ?? 0) + info.index - (pending ? 1 : 0))
  return { ...info, n, pending, ...(SEASONS[n % SEASONS.length] ?? SEASONS[0]!) }
}

export function weekKey(g: Game) {
  return isoWeek(g.today)
}

// ——— Действия ———

export const Act = {
  async ensureSettings(today: LocalDate) {
    if (settings()) return
    // Слабые значения: при входе со второго устройства победят настройки с сервера.
    await Store.put<SettingsData>('settings', { ...FALLBACK, seed: crypto.randomUUID(), created: today }, SETTINGS_ID, true)
  },

  setSettings: (part: Partial<SettingsData>) => Store.put('settings', part, SETTINGS_ID),

  unlock: (g: Game, f: Feature) => Store.put<Partial<SettingsData>>('settings', { unlocked: [...new Set([...(g.settings.unlocked ?? []), f])] }, SETTINGS_ID),

  /** Новый сезон: с ближайшего понедельника или сразу. Свет и уровни сохраняются. */
  newSeason: (g: Game, start: LocalDate) =>
    Store.put<Partial<SettingsData>>('settings', { seasonStart: start, seasonN: season(g).n + 1 }, SETTINGS_ID),

  setDay: (date: LocalDate, part: Partial<DayData>) => Store.put('day', part, dayId(date)),

  setMode: (date: LocalDate, mode: DayMode) => Store.put('day', { mode }, dayId(date)),

  async setMark(habitId: string, date: LocalDate, kind: MarkKind | null) {
    const id = markId(habitId, date)
    if (kind === null) return Store.remove(id)
    await Store.put<MarkData>('mark', { habitId, date, kind }, id)
  },

  /** Одно касание: минимум; второе — полная версия (если есть); третье снимает отметку. */
  async tapHabit(g: Game, h: Rec<HabitData>, mode: DayMode) {
    const cur = g.marksToday.get(h.id)
    const hasFull = !!h.data.full?.trim()
    let next: MarkKind | null
    if (!cur) next = mode === 'full' && hasFull ? 'full' : 'min'
    else if (cur === 'min' && hasFull && mode !== 'fog') next = 'full'
    else next = null
    await Act.setMark(h.id, g.today, next)
    if (next) chime(next === 'min')
  },

  async addTask(data: Omit<TaskData, 'created'> & { created?: LocalDate }) {
    return Store.put<TaskData>('task', { created: data.created ?? todayDate(), ...data })
  },

  async toggleTask(t: Rec<TaskData>, today: LocalDate) {
    const done = !t.data.done
    const date = t.data.date ?? (done ? today : null)
    await Store.patch<TaskData>(t.id, { done, doneDate: done ? today : undefined, date })
    if (done) chime()
  },

  /** Сделать главным на день: прежнее главное этого дня становится малым делом. */
  async makeMain(g: Game, id: string, date: LocalDate = g.today) {
    const { main } = dayTasks(g, date)
    if (main && main.id !== id) await Store.patch<TaskData>(main.id, { main: false })
    await Store.patch<TaskData>(id, { main: true, date })
  },

  /** Перенести дело на день. Главное остаётся главным, если у того дня главного ещё нет. */
  async setTaskDate(g: Game, id: string, date: LocalDate | null) {
    const t = g.tasks.find((x) => x.id === id)
    if (!t) return
    const keepMain = !!t.data.main && date !== null && !dayTasks(g, date).main
    await Store.patch<TaskData>(id, { date, main: keepMain, later: false })
  },

  moveTask: (id: string, date: LocalDate | null, later = false) => Store.patch<TaskData>(id, { date, later, main: false }),

  removeTask: (id: string) => Store.remove(id),

  addThought: (text: string) => Store.put<ThoughtData>('thought', { text: text.trim(), created: todayDate(), status: 'open' }),

  /** Записать мысль или ракушку. Без выбора — в Трюм, как раньше. */
  addEntry: (text: string, lane: ThoughtLane, opts: { shownFrom?: LocalDate; occasion?: string } = {}) =>
    Store.put<ThoughtData>('thought', { text: text.trim(), created: todayDate(), status: 'open', lane, ...opts }),

  /** «Важно не забыть»: обычное дело с днём и временем. Исходная мысль закрывается той же транзакцией. */
  async important(sourceId: string, title: string, date: LocalDate | null, time: string | undefined, thought?: Rec<ThoughtData>) {
    const today = todayDate()
    const ops: Parameters<typeof Store.batch>[0] = [
      { put: 'task', id: importantTaskId(sourceId), data: { title: title.trim(), date, time: time || undefined, created: today } satisfies TaskData },
    ]
    if (thought) ops.push({ patch: thought.id, part: { status: 'done', closedOn: today } satisfies Partial<ThoughtData> })
    await Store.batch(ops)
  },

  shellDone: (id: string, today: LocalDate) => Store.patch<ThoughtData>(id, { status: 'done', closedOn: today }),
  shellUndo: (id: string) => Store.patch<ThoughtData>(id, { status: 'open', closedOn: undefined }),
  /** Вернуть на «Сегодня»: срок в три дня начинается заново. */
  shellToToday: (id: string, today: LocalDate) => Store.patch<ThoughtData>(id, { status: 'open', lane: 'shell', shownFrom: today, closedOn: undefined }),
  release: (id: string, today: LocalDate) => Store.patch<ThoughtData>(id, { status: 'released', closedOn: today }),
  restore: (id: string) => Store.patch<ThoughtData>(id, { status: 'open', closedOn: undefined }),

  /** Отпустить всё, что унесло течением. «Когда-нибудь» и «По случаю» остаются. */
  async releaseDrifted(g: Game) {
    const ids = driftedIds(g.thoughts, g.today)
    await Store.batch(ids.map((id) => ({ patch: id, part: { status: 'released', closedOn: g.today } satisfies Partial<ThoughtData> })))
    return ids.length
  },

  async thoughtToTask(th: Rec<ThoughtData>, data: Partial<TaskData>) {
    await Act.addTask({ title: th.data.text, date: null, ...data })
    await Store.remove(th.id)
  },

  saveHabit: (data: HabitData, id?: string) => Store.put<HabitData>('habit', data, id),

  saveGoal: (data: GoalData, id?: string) => Store.put<GoalData>('goal', data, id),

  saveShadow: (data: ShadowData, id?: string) => Store.put<ShadowData>('shadow', data, id),

  async logUrge(data: Omit<UrgeData, 'time' | 'date'> & { date?: LocalDate }) {
    return Store.put<UrgeData>('urge', { date: todayDate(), time: Date.now(), ...data })
  },

  rate: (habitId: string, date: LocalDate, value: number) => Store.put<AutoRatingData>('autoRating', { habitId, date, value }),

  logFocus: (data: FocusData) => Store.put<FocusData>('focus', data),

  saveWeek: (g: Game, data: Omit<WeekData, 'date'>) => Store.put<WeekData>('week', { date: g.today, ...data }, weekId(isoWeek(g.today))),

  /** После паузы: все старые дела одним касанием уходят в Трюм. */
  async oldToInbox(g: Game) {
    for (const t of leftovers(g)) await Store.patch<TaskData>(t.id, { date: null, main: false })
  },

  async demoIfEmpty(today: LocalDate) {
    if (Store.all('habit').length) return
    const created = addDays(today, -20)
    await Store.put<Partial<SettingsData>>('settings', { created, onboarded: true }, SETTINGS_ID)
    const id = await Act.saveHabit({ name: 'Растяжка', anchor: 'После утреннего кофе', mini: '1 минута растяжки', full: '10 минут', created, schedule: [{ from: created, days: [0, 1, 2, 3, 4, 5, 6] }], why: 'Чтобы не болела спина' })
    const id2 = await Act.saveHabit({ name: 'Чтение', anchor: 'Когда лёг в кровать', mini: 'Одна страница', created, schedule: [{ from: created, days: [0, 1, 2, 3, 4] }] })
    for (let i = 20; i >= 1; i--) {
      const d = addDays(today, -i)
      if (i % 4) await Act.setMark(id, d, i % 3 ? 'full' : 'min')
      if (i % 5) await Act.setMark(id2, d, 'min')
    }
    await Act.addTask({ title: 'Созвон на испанском, 15 минут', firstMove: 'Открыть ссылку на звонок', date: today, main: true, time: '18:30' })
    await Act.addTask({ title: 'Продлить страховку', firstMove: 'Найти номер полиса', date: today })
    await Act.addThought('Купить подарок маме')
    await Act.addEntry('Помыть голову', 'shell', { shownFrom: today })
    await Act.addEntry('Написать Ане про выходные', 'shell', { shownFrom: addDays(today, -1) })
    await Act.addEntry('Испечь печенье', 'occasion', { occasion: 'когда будет свободный вечер' })
    await Act.addEntry('Разобрать фото с лета', 'shell', { shownFrom: addDays(today, -5) })
  },
}

export const dayMode = (g: Game): DayMode => g.day.mode ?? 'normal'

export const shellsOn = (g: Game) => g.settings.shells !== false

/** Записи Трюма по группам. */
export function hold(g: Game) {
  const by = (state: ReturnType<typeof shellState>) => g.thoughts.filter((t) => shellState(t.data, g.today) === state)
  return {
    open: by('hold'),
    shells: [...by('visible'), ...by('upcoming').filter((t) => t.data.lane === 'shell')],
    occasion: [...by('occasion'), ...by('upcoming').filter((t) => t.data.lane === 'occasion')],
    someday: by('someday'),
    drifted: by('drifted'),
    released: by('released'),
  }
}

/** Ракушки на «Сегодня». В туманный день и на экране возвращения их нет. */
export function shellsToday(g: Game) {
  if (!shellsOn(g) || dayMode(g) === 'fog' || isReturning(g)) return { shown: [], more: false }
  return todayShells(g.thoughts, g.today)
}
