import { useState } from 'react'
import { BALANCE } from '../../shared/domain/balance'
import { isBodyWeightGoal } from '../../shared/domain/shadow'
import type { GoalData, Rec, TaskData } from '../../shared/domain/types'
import { Empty, Field, Icon, Meter, Sheet } from '../components/ui'
import { Store } from '../db/store'
import { chime } from '../feedback'
import { Act, goalChapter, type Game } from '../model'
import { nav } from '../nav'
import { TaskRow } from './Today'

function islandProgress(g: Game, goal: Rec<GoalData>) {
  const ch = goalChapter(g, goal)
  return ch.steps.length ? ch.done / ch.steps.length : 0
}

export function MapScreen({ g }: { g: Game }) {
  const active = g.goals.filter((x) => x.data.status === 'active')
  const horizon = g.goals.filter((x) => x.data.status === 'horizon')
  const done = g.goals.filter((x) => x.data.status === 'done')
  const released = g.goals.filter((x) => x.data.status === 'released')
  const quiet = active.find((x) => goalChapter(g, x).quiet)
  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Карта</h1>
        <button className="btn" onClick={() => nav.open({ kind: 'goal' })}><Icon name="plus" size={18} /> Цель</button>
      </header>
      <p className="lead">Каждая цель — остров в тумане. Он открывается главами по 1–2 недели. Активных островов не больше трёх.</p>

      <svg className="sea-map" viewBox="0 0 360 200" role="img" aria-label={`Карта: активных островов ${active.length}`}>
        <rect width="360" height="200" rx="14" fill="var(--map-sea)" />
        {[30, 70, 110, 150].map((y) => <path key={y} d={`M0 ${y}q30 -6 60 0t60 0t60 0t60 0t60 0t60 0`} stroke="var(--map-wave)" fill="none" />)}
        <g transform="translate(180 170)">
          <path d="M-6 0L-4 -26H4L6 0Z" fill="var(--paper)" />
          <circle cy="-30" r="4" fill="var(--amber)" />
        </g>
        {active.map((goal, i) => {
          const [x, y] = ([[95, 72], [265, 72], [180, 48]] as const)[i] ?? [180, 60]
          const p = islandProgress(g, goal)
          return (
            <g key={goal.id} className="map-island" onClick={() => nav.open({ kind: 'island', id: goal.id })} role="button" tabIndex={0} aria-label={`Остров: ${goal.data.wish}`} onKeyDown={(e) => e.key === 'Enter' && nav.open({ kind: 'island', id: goal.id })}>
              <path d={`M${x - 40} ${y + 12}Q${x - 20} ${y - 18} ${x} ${y - 20}T${x + 40} ${y + 12}Z`} fill="var(--moss)" />
              <ellipse cx={x} cy={y} rx={46} ry={22} fill="var(--fog)" opacity={0.85 * (1 - p)} />
              <text x={x} y={y + 30} textAnchor="middle" className="map-label">{goal.data.wish.length > 22 ? `${goal.data.wish.slice(0, 21)}…` : goal.data.wish}</text>
            </g>
          )
        })}
        {horizon.slice(0, 5).map((goal, i) => <circle key={goal.id} cx={40 + i * 70} cy={16} r={3} fill="var(--fog)" />)}
      </svg>

      {quiet && <QuietNote g={g} goal={quiet} />}

      {active.length === 0 && <Empty>Островов пока нет. Начните с «Отплытия»: четыре вопроса, около трёх минут.</Empty>}
      <div className="cards">
        {active.map((goal) => {
          const ch = goalChapter(g, goal)
          return (
            <button key={goal.id} className="card goal-card" onClick={() => nav.open({ kind: 'island', id: goal.id })}>
              <strong>{goal.data.wish}</strong>
              <small>Глава {ch.n}: {ch.title}</small>
              <Meter value={ch.steps.length ? ch.done / ch.steps.length : 0} label={`Глава ${ch.n}: ${ch.done} из ${ch.steps.length}`} />
              <small>{ch.complete ? 'Глава пройдена — пора открыть следующую' : `До конца главы ${ch.left} ${ch.left === 1 ? 'шаг' : ch.left < 5 ? 'шага' : 'шагов'}`}</small>
            </button>
          )
        })}
      </div>

      {horizon.length > 0 && (
        <>
          <h2 className="section">На горизонте</h2>
          <p className="hint">Эти цели ждут без чувства вины.</p>
          {horizon.map((goal) => (
            <div className="item" key={goal.id}>
              <span className="item-text static"><span className="item-title">{goal.data.wish}</span></span>
              <button className="btn small" onClick={() => activate(g, goal)}>Поплыть</button>
            </div>
          ))}
        </>
      )}
      {(done.length > 0 || released.length > 0) && (
        <>
          <h2 className="section">Пройденное</h2>
          {done.map((goal) => <p key={goal.id} className="item-sub">Остров открыт: {goal.data.wish}</p>)}
          {released.map((goal) => <p key={goal.id} className="item-sub">Тихая бухта: {goal.data.wish}</p>)}
        </>
      )}
    </div>
  )
}

function activate(g: Game, goal: Rec<GoalData>) {
  const active = g.goals.filter((x) => x.data.status === 'active')
  if (active.length >= BALANCE.limits.activeGoals) {
    nav.open({ kind: 'pause', what: 'goal', then: { kind: 'island', id: goal.id } })
    void Act.saveGoal({ ...goal.data, status: 'active' }, goal.id)
    return
  }
  void Act.saveGoal({ ...goal.data, status: 'active' }, goal.id)
}

function QuietNote({ g, goal }: { g: Game; goal: Rec<GoalData> }) {
  const ask = (part: Partial<GoalData>) => Act.saveGoal({ ...goal.data, askedQuiet: g.today, ...part }, goal.id)
  return (
    <div className="card note">
      <p><span className="fox-name">Фонарь:</span> По острову «{goal.data.wish}» неделю тихо. Цель ещё ваша?</p>
      <div className="row wrap">
        <button className="btn" onClick={() => { void ask({}); nav.open({ kind: 'task', goalId: goal.id, date: null }) }}>Да, нужен шаг поменьше</button>
        <button className="btn" onClick={() => ask({ status: 'horizon' })}>Да, но позже</button>
        <button className="btn ghost" onClick={() => ask({ status: 'released' })}>Нет, отпускаю</button>
      </div>
    </div>
  )
}

export function PauseGoalSheet({ g }: { g: Game }) {
  const active = g.goals.filter((x) => x.data.status === 'active')
  return (
    <Sheet title="Что поставим на паузу?">
      <p>Активных островов больше трёх. Одну цель можно отправить на горизонт — она подождёт.</p>
      {active.map((goal) => (
        <div className="item" key={goal.id}>
          <span className="item-text static"><span className="item-title">{goal.data.wish}</span></span>
          <button className="btn small" onClick={() => { void Act.saveGoal({ ...goal.data, status: 'horizon' }, goal.id); nav.close() }}>На горизонт</button>
        </div>
      ))}
      <button className="btn ghost block" onClick={nav.close}>Оставить все</button>
    </Sheet>
  )
}

export function GoalSheet({ g }: { g: Game }) {
  const [step, setStep] = useState(0)
  const [wish, setWish] = useState('')
  const [outcome, setOutcome] = useState('')
  const [obstacle, setObstacle] = useState('')
  const [planIf, setPlanIf] = useState('')
  const [planThen, setPlanThen] = useState('')
  const [chapter, setChapter] = useState('Первая глава')
  const [steps, setSteps] = useState<{ n: string; m: string }[]>([{ n: '', m: '' }, { n: '', m: '' }, { n: '', m: '' }])
  const body = isBodyWeightGoal(wish) || isBodyWeightGoal(outcome)
  const filled = steps.filter((s) => s.n.trim())
  const can = [wish.trim() && !body, outcome.trim() && !body, obstacle.trim(), planIf.trim() && planThen.trim(), filled.length >= BALANCE.limits.chapterMin][step]

  const save = async () => {
    const active = g.goals.filter((x) => x.data.status === 'active').length
    const id = await Act.saveGoal({
      wish: wish.trim(), outcome: outcome.trim(), obstacle: obstacle.trim(), planIf: planIf.trim(), planThen: planThen.trim(),
      status: 'active', created: g.today, chapters: [chapter.trim() || 'Первая глава'],
    })
    for (const s of filled) await Act.addTask({ title: s.n.trim(), firstMove: s.m.trim() || undefined, date: null, goalId: id, chapter: 1 })
    chime()
    if (active >= BALANCE.limits.activeGoals) nav.open({ kind: 'pause', what: 'goal', then: { kind: 'island', id } })
    else nav.open({ kind: 'island', id })
  }

  const titles = ['Желание', 'Результат', 'Препятствие', 'План', 'Шаги первой главы']
  return (
    <Sheet title={`Отплытие · ${titles[step]}`}>
      <div className="steps-dots" aria-hidden="true">{titles.map((t, i) => <span key={t} className={i <= step ? 'on' : ''} />)}</div>
      {step === 0 && <Field label="Чего хочу?" value={wish} onChange={setWish} placeholder="Говорить по-испански с соседями" autoFocus multiline />}
      {step === 1 && <Field label="Как пойму, что получилось?" value={outcome} onChange={setOutcome} placeholder="Провести 15-минутный разговор без перевода" autoFocus multiline hint="Проверка: будет ли видно со стороны, что цель достигнута?" />}
      {body && <p className="note">Цели про вес, голодание и диеты Маяк не ведёт: они легко превращаются в борьбу с собой. Сформулируйте через действие — «гулять 30 минут после ужина», «готовить обед дома».</p>}
      {step === 2 && <Field label="Что во мне помешает?" value={obstacle} onChange={setObstacle} placeholder="Вечером устаю и открываю ленту" autoFocus multiline hint="Препятствие внутри вас, а не обстоятельства. Это самая полезная часть." />}
      {step === 3 && (
        <>
          <p className="hint">План «если — то» на это препятствие.</p>
          <Field label="Если…" value={planIf} onChange={setPlanIf} placeholder={obstacle || 'Сел на диван после ужина'} autoFocus />
          <Field label="…то я" value={planThen} onChange={setPlanThen} placeholder="Открою урок на 5 минут" />
        </>
      )}
      {step === 4 && (
        <>
          <Field label="Название главы" value={chapter} onChange={setChapter} hint="Глава — 1–2 недели. Весь путь до финиша планировать не нужно." />
          {steps.map((s, i) => (
            <div className="step-input" key={i}>
              <Field label={`Шаг ${i + 1}`} value={s.n} onChange={(v) => setSteps(steps.map((x, j) => (j === i ? { ...x, n: v } : x)))} placeholder={i === 0 ? 'Найти приложение для уроков' : ''} />
              <Field label="С чего начнёте в первые 2 минуты?" value={s.m} onChange={(v) => setSteps(steps.map((x, j) => (j === i ? { ...x, m: v } : x)))} />
            </div>
          ))}
          {steps.length < BALANCE.limits.chapterMax && <button className="add-row" onClick={() => setSteps([...steps, { n: '', m: '' }])}><Icon name="plus" size={18} /> Ещё шаг</button>}
          <p className="hint">В главе от {BALANCE.limits.chapterMin} до {BALANCE.limits.chapterMax} шагов.</p>
        </>
      )}
      <div className="row">
        {step > 0 && <button className="btn ghost" onClick={() => setStep(step - 1)}>Назад</button>}
        <button className="btn primary grow" disabled={!can} onClick={() => (step < 4 ? setStep(step + 1) : void save())}>{step < 4 ? 'Дальше' : 'Отплыть'}</button>
      </div>
    </Sheet>
  )
}

export function IslandSheet({ g, id }: { g: Game; id: string }) {
  const goal = g.goals.find((x) => x.id === id)
  const [nextTitle, setNextTitle] = useState('')
  if (!goal) return null
  const ch = goalChapter(g, goal)
  const openNext = async () => {
    await Act.saveGoal({ ...goal.data, chapters: [...goal.data.chapters, nextTitle.trim() || `Глава ${ch.n + 1}`] }, goal.id)
    setNextTitle('')
    nav.open({ kind: 'task', goalId: goal.id, date: null })
  }
  return (
    <Sheet title={goal.data.wish} wide>
      <p><strong>Результат:</strong> {goal.data.outcome}</p>
      <p className="if-then">Если <em>{goal.data.planIf.toLowerCase()}</em>, то <em>{goal.data.planThen.toLowerCase()}</em></p>
      <h3 className="list-title">Глава {ch.n}: {ch.title} <span className="count">{ch.done} из {ch.steps.length}</span></h3>
      {ch.steps.map((s) => <StepRow key={s.id} g={g} t={s} />)}
      {ch.steps.length < BALANCE.limits.chapterMax && (
        <button className="add-row" onClick={() => nav.open({ kind: 'task', goalId: goal.id, date: null })}><Icon name="plus" size={18} /> Шаг</button>
      )}
      {ch.complete && goal.data.status === 'active' && (
        <div className="card note">
          <p><span className="fox-name">Фонарь:</span> Глава пройдена! Туман над островом расступился. В Журнале новая страница дневника.</p>
          <Field label="Следующая глава" value={nextTitle} onChange={setNextTitle} placeholder={`Глава ${ch.n + 1}`} />
          <div className="row wrap">
            <button className="btn primary" onClick={openNext}>Открыть главу</button>
            <button className="btn" onClick={() => { void Act.saveGoal({ ...goal.data, status: 'done', doneDate: g.today }, goal.id); chime(); nav.close(); nav.toast('Остров открыт целиком. Огонь на нём будет гореть всегда.') }}>Цель достигнута</button>
          </div>
        </div>
      )}
      <details>
        <summary>Желание и препятствие</summary>
        <p>{goal.data.wish}</p>
        <p>Препятствие: {goal.data.obstacle}</p>
      </details>
      <div className="row wrap actions">
        {goal.data.status === 'active' && <button className="btn" onClick={() => { void Act.saveGoal({ ...goal.data, status: 'horizon' }, goal.id); nav.close() }}>На горизонт</button>}
        <button className="btn ghost" onClick={() => { void Act.saveGoal({ ...goal.data, status: 'released' }, goal.id); nav.close(); nav.toast('Отпущенный остров остаётся тихой бухтой.') }}>Отпустить</button>
      </div>
    </Sheet>
  )
}

function StepRow({ g, t }: { g: Game; t: Rec<TaskData> }) {
  if (t.data.date === g.today || t.data.done) return <TaskRow g={g} t={t} />
  return (
    <div className="item">
      <button className="tick" onClick={() => Act.toggleTask(t, g.today)} aria-label={`Отметить шаг: ${t.data.title}`} />
      <button className="item-text" onClick={() => nav.open({ kind: 'task', id: t.id })}>
        <span className="item-title">{t.data.title}</span>
        <span className={`item-sub${t.data.firstMove ? '' : ' ask-move'}`}>{t.data.firstMove ? `начать: ${t.data.firstMove}` : 'С чего начнёте в первые 2 минуты?'}</span>
      </button>
      <button className="btn small" onClick={() => Store.patch<TaskData>(t.id, { date: g.today })}>В сегодня</button>
    </div>
  )
}
