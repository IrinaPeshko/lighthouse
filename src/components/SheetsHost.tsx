import type { Game } from '../model'
import type { Sheet } from '../nav'
import { DiarySheet, WeekSheet } from '../screens/Journal'
import { GoalSheet, IslandSheet, PauseGoalSheet } from '../screens/MapScreen'
import { HabitDetailSheet, HabitSheet } from '../screens/Garden'
import { SettingsSheet } from '../screens/Settings'
import { ShadowSheet, SlipSheet, UrgeSheet } from '../screens/Shadows'
import { EntrySheet, EveningSheet, HelperSheet, InboxSheet, LeftoversSheet, SortSheet, TaskSheet } from './DaySheets'

/** Одно открытое окно за раз; key сбрасывает состояние формы при смене окна. */
export function DaySheetsHost({ g, sheet }: { g: Game; sheet: Sheet }) {
  const key = JSON.stringify(sheet)
  switch (sheet.kind) {
    case 'inbox': return <InboxSheet key={key} g={g} />
    case 'entry': return <EntrySheet key={key} g={g} id={sheet.id} />
    case 'sort': return <SortSheet key={key} g={g} />
    case 'task': return <TaskSheet key={key} g={g} id={sheet.id} main={sheet.main} date={sheet.date} goalId={sheet.goalId} />
    case 'leftovers': return <LeftoversSheet key={key} g={g} />
    case 'evening': return <EveningSheet key={key} g={g} />
    case 'helper': return <HelperSheet key={key} g={g} taskId={sheet.taskId} />
    case 'habit': return <HabitSheet key={key} g={g} id={sheet.id} />
    case 'habitCard': return <HabitDetailSheet key={key} g={g} id={sheet.id} />
    case 'goal': return <GoalSheet key={key} g={g} />
    case 'island': return <IslandSheet key={key} g={g} id={sheet.id} />
    case 'pause': return <PauseGoalSheet key={key} g={g} />
    case 'shadow': return <ShadowSheet key={key} g={g} id={sheet.id} plan={sheet.plan} />
    case 'urge': return <UrgeSheet key={key} g={g} shadowId={sheet.shadowId} />
    case 'slip': return <SlipSheet key={key} g={g} shadowId={sheet.shadowId} urgeId={sheet.urgeId} />
    case 'week': return <WeekSheet key={key} g={g} />
    case 'settings': return <SettingsSheet key={key} g={g} />
    case 'diary': return <DiarySheet key={key} n={sheet.n} />
  }
}
