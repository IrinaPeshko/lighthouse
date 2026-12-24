import { BALANCE } from '../../shared/domain/balance'
import { goalChapter, season, shadowInfo, type Game } from '../model'
import { Scene } from './Scene'

/** Сцена, собранная из состояния игры. */
export function SceneFor({ g, hour, compact }: { g: Game; hour: number; compact?: boolean }) {
  const dl = g.world.light.get(g.today)
  const light = dl?.total ?? 0
  const trees = g.activeHabits.map((h) => g.world.habits.get(h.id)?.stage ?? 0)
  const active = g.shadows.filter((s) => !s.data.released)
  const clarity = active.map((s) => shadowInfo(g, s).clarity ?? 0)
  const fog = active.length ? 0.85 * (1 - clarity.reduce((a, b) => a + b, 0) / clarity.length) : 0
  const islands = g.goals
    .filter((goal) => goal.data.status === 'active' || goal.data.status === 'done')
    .map((goal) => {
      if (goal.data.status === 'done') return 1
      const ch = goalChapter(g, goal)
      const prev = goal.data.chapters.length - 1
      return Math.min(0.95, (prev + (ch.steps.length ? ch.done / ch.steps.length : 0)) / (prev + 2))
    })
  return (
    <Scene
      hour={hour}
      beam={Math.min(1, light / (BALANCE.light.actionCap * 0.75))}
      lit={!!dl?.active}
      level={g.world.level.level}
      trees={trees}
      fog={fog}
      islands={islands}
      finds={g.world.finds.length}
      compact={compact}
      weather={season(g).weather}
      tint={season(g).tint}
    />
  )
}
