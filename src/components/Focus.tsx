import { useEffect, useRef, useState } from 'react'
import type { TaskData } from '../../shared/domain/types'
import { chime } from '../feedback'
import { Act, type Game } from '../model'
import { nav } from '../nav'
import { SeaToggle } from './SeaToggle'

const KEY = 'mayak.focus'

/** Фокус считает время от отметки старта, поэтому верен и после блокировки экрана. */
export function FocusOverlay({ g, taskId, minutes: initial }: { g: Game; taskId?: string; minutes: number }) {
  const task = taskId ? g.tasks.find((t) => t.id === taskId) : undefined
  const [minutes, setMinutes] = useState(initial)
  const [startedAt, setStartedAt] = useState<number | null>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { taskId?: string; startedAt: number; minutes: number } | null
      if (saved && saved.taskId === taskId && Date.now() - saved.startedAt < saved.minutes * 60_000) return saved.startedAt
    } catch {
      /* нет сохранённого фокуса */
    }
    return null
  })
  const [now, setNow] = useState(Date.now())
  const [phase, setPhase] = useState<'focus' | 'rest' | 'done'>('focus')
  const restStart = useRef(0)
  const logged = useRef(false)

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [])

  const elapsed = startedAt ? Math.floor((now - startedAt) / 1000) : 0
  const left = Math.max(0, minutes * 60 - elapsed)

  const log = async (secs: number) => {
    if (logged.current || secs < 60) return
    logged.current = true
    await Act.logFocus({ date: g.today, minutes: Math.round(secs / 60), taskId })
  }

  useEffect(() => {
    if (phase === 'focus' && startedAt && left === 0) {
      void log(minutes * 60)
      localStorage.removeItem(KEY)
      chime()
      restStart.current = Date.now()
      setPhase('rest')
    }
  })

  const start = (m: number) => {
    setMinutes(m)
    const t = Date.now()
    setStartedAt(t)
    localStorage.setItem(KEY, JSON.stringify({ taskId, startedAt: t, minutes: m }))
  }

  const stop = async () => {
    await log(elapsed)
    localStorage.removeItem(KEY)
    nav.overlay(null)
    if (elapsed >= 60) nav.toast(`Засчитано ${Math.round(elapsed / 60)} мин фокуса.`)
  }

  const markDone = async () => {
    if (task && !task.data.done) await Act.toggleTask(task as typeof task & { data: TaskData }, g.today)
    await stop()
  }

  const restLeft = Math.max(0, 5 * 60 - Math.floor((now - restStart.current) / 1000))
  const show = phase === 'rest' ? restLeft : startedAt ? left : minutes * 60
  const mm = Math.floor(show / 60)
  const ss = String(show % 60).padStart(2, '0')

  return (
    <div className="overlay focus" role="dialog" aria-modal="true" aria-label="Фокус">
      <svg className="focus-sea" viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="92" fill="none" stroke="rgba(243,237,224,.12)" />
        <g className={startedAt && phase === 'focus' ? 'sweep' : ''}>
          <path d="M100 100L196 82L196 118Z" fill="rgba(245,184,75,.35)" />
        </g>
        <circle cx="100" cy="100" r="6" fill="#F5B84B" />
      </svg>
      <SeaToggle />
      <p className="focus-task">{task?.data.title ?? 'Фокус'}</p>
      {task?.data.firstMove && phase === 'focus' && <p className="wave-text">Первое движение: {task.data.firstMove}</p>}
      {task?.data.companion && <p className="wave-text soft">Спутник: {task.data.companion}</p>}
      <p className="timer">{mm}:{ss}</p>
      {phase === 'rest' && <p className="wave-text">Привал. Встаньте, посмотрите вдаль, попейте воды.</p>}
      {!startedAt ? (
        <>
          <div className="row center">
            {[5, 10, 25, 50].filter((m) => m !== 5 || initial === 5).map((m) => (
              <button key={m} className={`btn${m === minutes ? ' primary' : ' light'}`} onClick={() => setMinutes(m)}>{m} мин</button>
            ))}
          </div>
          <div className="row center">
            <button className="btn primary" onClick={() => start(minutes)}>Начать</button>
            <button className="btn ghost light" onClick={() => nav.overlay(null)}>Не сейчас</button>
          </div>
          <p className="wave-text soft">Фонарь тихо работает рядом.</p>
        </>
      ) : phase === 'focus' ? (
        <div className="row center">
          {task && <button className="btn primary" onClick={markDone}>Дело сделано</button>}
          <button className="btn ghost light" onClick={stop}>Остановить</button>
        </div>
      ) : (
        <div className="row center">
          {task && !task.data.done && <button className="btn primary" onClick={markDone}>Дело сделано</button>}
          <button className="btn light" onClick={() => { logged.current = false; setPhase('focus'); start(minutes) }}>Ещё круг</button>
          <button className="btn ghost light" onClick={() => nav.overlay(null)}>Закончить</button>
        </div>
      )}
    </div>
  )
}
