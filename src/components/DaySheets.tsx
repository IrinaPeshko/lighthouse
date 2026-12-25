import { useState } from 'react'
import { focusMinutes, smallTaskLimit } from '../../shared/domain/modes'
import { addDays, diffDays } from '../../shared/domain/dates'
import type { Rec, TaskData, ThoughtData } from '../../shared/domain/types'
import { Store } from '../db/store'
import { chime } from '../feedback'
import { Act, dayMode, inboxTasks, leftovers, todayTasks, unlocked, type Game } from '../model'
import { nav } from '../nav'
import { DISTRACTIONS, FOX, OBSTACLES, type Obstacle } from '../texts/ru'
import { DatePick } from './DatePick'
import { Chips, Empty, Field, Icon, PickerInput, Sheet } from './ui'

// ——— Трюм: всё из головы ———

export function InboxSheet({ g }: { g: Game }) {
  const [text, setText] = useState('')
  const old = g.thoughts.filter((t) => diffDays(g.today, t.data.created) > 30)
  const undated = inboxTasks(g)
  const save = async () => {
    if (!text.trim()) return
    await Act.addThought(text)
    setText('')
    chime(true)
  }
  return (
    <Sheet title="Трюм">
      <form className="capture" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Field label="Что в голове?" value={text} onChange={setText} placeholder="Продлить страховку…" autoFocus hint="Без категорий и дат. Разберём потом." />
        <button className="btn primary" type="submit" disabled={!text.trim()}>Сохранить</button>
      </form>

      {g.thoughts.length > 0 && (
        <>
          <h3 className="list-title">Записано <span className="count">{g.thoughts.length}</span></h3>
          <ul className="plain">
            {g.thoughts.slice(-6).reverse().map((t) => <li key={t.id}>{t.data.text}</li>)}
          </ul>
          <div className="row wrap">
            {unlocked(g, 'sort') ? (
              <button className="btn primary" onClick={() => nav.open({ kind: 'sort' })}>Разобрать по одной</button>
            ) : (
              <button className="btn" onClick={async () => { await Act.unlock(g, 'sort'); nav.open({ kind: 'sort' }) }}>Разобрать сейчас (разбор откроется на 3-й день)</button>
            )}
            {old.length > 0 && (
              <button className="btn ghost" onClick={async () => { for (const t of old) await Store.remove(t.id); nav.toast(`Отпустили: ${old.length}`) }}>
                Отпустить старше месяца ({old.length})
              </button>
            )}
          </div>
        </>
      )}

      {undated.length > 0 && (
        <>
          <h3 className="list-title">Дела без даты</h3>
          {undated.map((t) => (
            <div className="item" key={t.id}>
              <span className="item-text static">
                <span className="item-title">{t.data.title}</span>
                <span className="item-sub">{t.data.later ? 'Когда-нибудь' : 'На этой неделе'}</span>
              </span>
              <button className="btn small" onClick={() => Act.moveTask(t.id, g.today)}>В сегодня</button>
            </div>
          ))}
        </>
      )}
    </Sheet>
  )
}

export function SortSheet({ g }: { g: Game }) {
  const th = g.thoughts[0]
  const [important, setImportant] = useState<'y' | 'n'>()
  const [urgent, setUrgent] = useState<'y' | 'n'>()
  const [next, setNext] = useState('')
  const [goalPick, setGoalPick] = useState(false)
  if (!th) {
    return (
      <Sheet title="Разбор">
        <Empty>Трюм пуст. Голова свободна.</Empty>
        <button className="btn primary block" onClick={nav.close}>Хорошо</button>
      </Sheet>
    )
  }
  const reset = () => { setImportant(undefined); setUrgent(undefined); setNext(''); setGoalPick(false) }
  const title = next.trim() || th.data.text
  const to = async (data: Partial<TaskData> | null) => {
    if (data) await Act.thoughtToTask({ ...th, data: { ...th.data, text: title } } as Rec<ThoughtData>, data)
    else await Store.remove(th.id)
    reset()
  }
  const suggest = important === 'y' && urgent === 'y' ? 'today' : important === 'y' ? 'week' : urgent === 'y' ? 'today' : important === 'n' && urgent === 'n' ? 'later' : ''
  const goals = g.goals.filter((x) => x.data.status === 'active')
  const yn = [{ v: 'y' as const, label: 'Да' }, { v: 'n' as const, label: 'Нет' }]
  return (
    <Sheet title={`Разбор · осталось ${g.thoughts.length}`}>
      <blockquote className="thought">{th.data.text}</blockquote>
      <div className="ask"><span>Важно?</span><Chips label="Важно?" options={yn} value={important} onChange={setImportant} /></div>
      <div className="ask"><span>Срочно?</span><Chips label="Срочно?" options={yn} value={urgent} onChange={setUrgent} /></div>
      <Field label="Какое следующее действие?" value={next} onChange={setNext} placeholder={th.data.text} hint="Конкретно и физически: «позвонить в страховую», а не «страховка»." />
      {goalPick ? (
        <div className="stack">
          {goals.map((goal) => (
            <button key={goal.id} className="btn block" onClick={() => to({ goalId: goal.id, chapter: goal.data.chapters.length })}>
              Шаг к цели: {goal.data.wish}
            </button>
          ))}
          <button className="btn ghost" onClick={() => setGoalPick(false)}>Назад</button>
        </div>
      ) : (
        <div className="outcomes">
          <button className={`btn${suggest === 'today' ? ' primary' : ''}`} onClick={() => to({ date: g.today })}>Сегодня</button>
          <button className={`btn${suggest === 'week' ? ' primary' : ''}`} onClick={() => to({ date: null })}>На этой неделе</button>
          {goals.length > 0 && <button className="btn" onClick={() => setGoalPick(true)}>Шаг к цели</button>}
          <button className={`btn${suggest === 'later' ? ' primary' : ''}`} onClick={() => to({ date: null, later: true })}>Когда-нибудь</button>
          <button className="btn ghost" onClick={() => to(null)}>Удалить</button>
        </div>
      )}
    </Sheet>
  )
}

// ——— Дело ———

export function TaskSheet({ g, id, main, date, goalId }: { g: Game; id?: string; main?: boolean; date?: string | null; goalId?: string }) {
  const t = id ? g.tasks.find((x) => x.id === id) : undefined
  const [title, setTitle] = useState(t?.data.title ?? '')
  const [firstMove, setFirstMove] = useState(t?.data.firstMove ?? '')
  const [time, setTime] = useState(t?.data.time ?? '')
  const [companion, setCompanion] = useState(t?.data.companion ?? '')
  const [when, setWhen] = useState<string | null>(t ? t.data.date : (date ?? null))
  const isMain = t ? !!t.data.main : !!main
  const { small } = todayTasks(g)
  const overLimit = !t && !main && !goalId && date === g.today && small.length >= smallTaskLimit(dayMode(g))

  const save = async () => {
    if (!title.trim()) return
    const part = { title: title.trim(), firstMove: firstMove.trim() || undefined, time: time || undefined, companion: companion.trim() || undefined }
    if (t) {
      await Store.patch<TaskData>(t.id, part)
      if (when !== t.data.date) await Act.setTaskDate(g, t.id, when)
    } else {
      const goal = goalId ? g.goals.find((x) => x.id === goalId) : undefined
      const newId = await Act.addTask({ ...part, date: when, goalId, chapter: goal?.data.chapters.length })
      if (main && when) await Act.makeMain(g, newId, when)
    }
    nav.close()
  }

  if (overLimit) {
    return (
      <Sheet title="Что поставим на паузу?">
        <p>На сегодня уже {small.length} малых дел{small.length < 5 ? 'а' : ''}. Меньше выбор — легче начать.</p>
        {small.map((s) => (
          <div className="item" key={s.id}>
            <span className="item-text static"><span className="item-title">{s.data.title}</span></span>
            <button className="btn small" onClick={() => Act.moveTask(s.id, null)}>В Трюм</button>
          </div>
        ))}
        <button className="btn ghost block" onClick={() => nav.open({ kind: 'task', date: null })}>Записать без даты</button>
      </Sheet>
    )
  }

  return (
    <Sheet title={t ? 'Дело' : isMain ? 'Главное дело дня' : goalId ? 'Новый шаг' : 'Новое дело'}>
      <form onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Field label="Что сделать" value={title} onChange={setTitle} placeholder="Продлить страховку" autoFocus={!t} />
        <Field label="Первое движение" value={firstMove} onChange={setFirstMove} placeholder="Открыть ссылку на звонок" hint="То, что можно начать за 2 минуты." />
        <div className="two">
          <div className="field">
            <label htmlFor="task-time">Время</label>
            <PickerInput id="task-time" type="time" value={time} onChange={setTime} placeholder="Не указано" />
          </div>
          <Field label="Спутник" value={companion} onChange={setCompanion} placeholder="Подкаст, музыка" />
        </div>
        {!t?.data.done && <DatePick today={g.today} value={when} onChange={setWhen} allowNone={!isMain || !!t} />}
        <button className="btn primary block" type="submit" disabled={!title.trim() || (isMain && !t && !when)}>{t ? 'Сохранить' : 'Добавить'}</button>
      </form>
      {t && (
        <div className="row wrap actions">
          {!t.data.main && <button className="btn" onClick={() => { void Act.makeMain(g, t.id, t.data.date && t.data.date >= g.today ? t.data.date : g.today); nav.close() }}>Сделать главным</button>}
          {unlocked(g, 'focus') && <button className="btn" onClick={() => { nav.overlay({ kind: 'focus', taskId: t.id, minutes: focusMinutes(dayMode(g)) }) }}>Фокус</button>}
          <button className="btn" onClick={() => { void Act.moveTask(t.id, null); nav.close() }}>В Трюм</button>
          {unlocked(g, 'focus') && <button className="btn ghost" onClick={() => nav.open({ kind: 'helper', taskId: t.id })}>Не могу начать</button>}
          <button className="btn ghost" onClick={() => { void Act.removeTask(t.id); nav.close() }}>Убрать</button>
        </div>
      )}
    </Sheet>
  )
}

// ——— Незавершённое: про каждое решаем ———

function Decide({ g, tasks }: { g: Game; tasks: Rec<TaskData>[] }) {
  if (!tasks.length) return <Empty>Незаконченного нет.</Empty>
  const tomorrow = addDays(g.today, 1)
  return (
    <>
      {tasks.map((t) => (
        <div className="decide" key={t.id}>
          <span className="item-title">{t.data.title}</span>
          <div className="row wrap">
            {t.data.date !== g.today && <button className="btn small" onClick={() => Act.moveTask(t.id, g.today)}>Сегодня</button>}
            <button className="btn small" onClick={() => Act.moveTask(t.id, tomorrow)}>Завтра</button>
            <button className="btn small" onClick={() => Act.moveTask(t.id, null)}>Позже</button>
            <button className="btn small ghost" onClick={() => Act.removeTask(t.id)}>Отпустить</button>
          </div>
        </div>
      ))}
    </>
  )
}

export function LeftoversSheet({ g }: { g: Game }) {
  const old = leftovers(g)
  return (
    <Sheet title="С прошлых дней">
      <p className="hint">Дела не переезжают сами. Решите про каждое — это займёт минуту.</p>
      <Decide g={g} tasks={old} />
      {old.length > 1 && <button className="btn ghost block" onClick={() => Act.oldToInbox(g)}>Всё в Трюм одним касанием</button>}
    </Sheet>
  )
}

// ——— Вечерний свиток ———

export function EveningSheet({ g }: { g: Game }) {
  const [step, setStep] = useState(0)
  const [tomorrowMain, setTomorrowMain] = useState('')
  const [good, setGood] = useState(g.day.good ?? '')
  const [head, setHead] = useState<string | undefined>(g.day.headFree ? String(g.day.headFree) : undefined)
  const tomorrow = addDays(g.today, 1)
  const unfinished = g.tasks.filter((t) => !t.data.done && t.data.date !== null && t.data.date <= g.today)
  const plannedMain = g.tasks.find((t) => t.data.date === tomorrow && t.data.main)
  const candidates = [...inboxTasks(g), ...g.tasks.filter((t) => t.data.date === tomorrow && !t.data.main)]

  const finish = async () => {
    if (tomorrowMain.trim()) {
      const id = await Act.addTask({ title: tomorrowMain.trim(), date: tomorrow })
      await Store.patch<TaskData>(id, { main: true })
    }
    await Act.setDay(g.today, { scroll: true, good: good.trim() || undefined, headFree: head ? Number(head) : undefined })
    chime()
    nav.close()
    nav.toast(FOX.closed)
  }

  return (
    <Sheet title={`Вечерний свиток · ${step + 1} из 3`}>
      {step === 0 && (
        <>
          <h3 className="list-title">Что осталось незаконченным</h3>
          <Decide g={g} tasks={unfinished} />
          <button className="btn primary block" onClick={() => setStep(1)}>Дальше</button>
        </>
      )}
      {step === 1 && (
        <>
          <h3 className="list-title">Главное дело на завтра</h3>
          {plannedMain ? (
            <p className="thought">{plannedMain.data.title}</p>
          ) : (
            <>
              <Field label="Что завтра главное?" value={tomorrowMain} onChange={setTomorrowMain} placeholder="Одно дело" />
              {candidates.length > 0 && (
                <div className="chips">
                  {candidates.slice(0, 6).map((t) => (
                    <button key={t.id} className="chip" onClick={async () => { await Store.patch<TaskData>(t.id, { date: tomorrow, main: true }); setStep(2) }}>
                      {t.data.title}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          <div className="row">
            <button className="btn ghost" onClick={() => setStep(0)}>Назад</button>
            <button className="btn primary grow" onClick={() => setStep(2)}>Дальше</button>
          </div>
        </>
      )}
      {step === 2 && (
        <>
          <Field label="Одна удача сегодня" value={good} onChange={setGood} placeholder="Даже маленькая" />
          <p className="label">Насколько свободна голова?</p>
          <Chips label="Насколько свободна голова" options={['1', '2', '3', '4', '5'].map((v) => ({ v, label: v }))} value={head} onChange={setHead} />
          <p className="hint">1 — всё крутится в голове, 5 — пусто и спокойно. Если что-то крутится, сбросьте это в Трюм.</p>
          <div className="row">
            <button className="btn ghost" onClick={() => nav.open({ kind: 'inbox' })}>В Трюм</button>
            <button className="btn primary grow" onClick={finish}>Закрыть день</button>
          </div>
        </>
      )}
    </Sheet>
  )
}

// ——— Не могу начать ———

export function HelperSheet({ g, taskId }: { g: Game; taskId?: string }) {
  const task = taskId ? g.tasks.find((t) => t.id === taskId) : todayTasks(g).main
  const [ob, setOb] = useState<Obstacle>()
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [checked, setChecked] = useState<string[]>([])
  const focus = (minutes: number, id = task?.id) => nav.overlay({ kind: 'focus', taskId: id, minutes })

  if (!ob) {
    return (
      <Sheet title="Что мешает?">
        {task && <p className="hint">Дело: {task.data.title}</p>}
        <div className="stack">
          {OBSTACLES.map((o) => <button key={o.id} className="btn block left" onClick={() => setOb(o)}>{o.label}</button>)}
        </div>
      </Sheet>
    )
  }
  return (
    <Sheet title={ob.label}>
      <p>{ob.tip}</p>
      {ob.action === 'firstMove' && (
        <>
          <Field label="Первое движение" value={a} onChange={setA} placeholder="Открыть файл" autoFocus />
          <button className="btn primary block" disabled={!a.trim()} onClick={async () => { if (task) await Store.patch<TaskData>(task.id, { firstMove: a.trim() }); focus(10) }}>Записать и начать на 10 минут</button>
        </>
      )}
      {ob.action === 'cut' && (
        <>
          <Field label="Кусок на 10 минут" value={a} onChange={setA} placeholder="Набросать план из трёх пунктов" autoFocus />
          <button className="btn primary block" disabled={!a.trim()} onClick={async () => {
            const id = await Act.addTask({ title: a.trim(), date: g.today, goalId: task?.data.goalId, chapter: task?.data.chapter })
            focus(10, id)
          }}>Сделать этот кусок</button>
        </>
      )}
      {ob.action === 'companion' && (
        <>
          <Field label="Спутник — только для этого дела" value={a || task?.data.companion || ''} onChange={setA} placeholder="Любимый подкаст" />
          <button className="btn primary block" onClick={async () => { if (task && a.trim()) await Store.patch<TaskData>(task.id, { companion: a.trim() }); focus(5) }}>Только 5 минут</button>
        </>
      )}
      {ob.action === 'fear' && (
        <>
          <Field label="Тревожная мысль" value={a} onChange={setA} placeholder="Получится плохо, и все увидят" multiline />
          <Field label="Более точная мысль рядом" value={b} onChange={setB} placeholder="Черновик никто не увидит. Его можно выбросить." multiline />
          <button className="btn primary block" onClick={() => focus(10)}>Черновик на 10 минут</button>
        </>
      )}
      {ob.action === 'fog' && (
        <div className="stack">
          <button className="btn primary block" onClick={async () => { await Act.setMode(g.today, 'fog'); nav.close(); nav.toast(FOX.fog) }}>Включить туманный день</button>
          <button className="btn block" onClick={() => { nav.close(); nav.toast('Отдых — тоже решение. Остров подождёт.') }}>Отдохнуть</button>
          {dayMode(g) === 'fog' && <p className="hint">Туманный день уже включён: хватит минимума.</p>}
        </div>
      )}
      {ob.action === 'distract' && (
        <>
          <div className="stack">
            {DISTRACTIONS.map((d) => (
              <label key={d} className="check-row">
                <input type="checkbox" checked={checked.includes(d)} onChange={(e) => setChecked(e.target.checked ? [...checked, d] : checked.filter((x) => x !== d))} />
                {d}
              </label>
            ))}
          </div>
          <button className="btn primary block" onClick={() => focus(10)}>Фокус на 10 минут</button>
        </>
      )}
      <button className="btn ghost block" onClick={() => setOb(undefined)}><Icon name="back" size={18} /> Другая причина</button>
    </Sheet>
  )
}

