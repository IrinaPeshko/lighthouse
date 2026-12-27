import { useState } from 'react'
import { focusMinutes, smallTaskLimit } from '../../shared/domain/modes'
import { addDays, diffDays } from '../../shared/domain/dates'
import type { Rec, TaskData, ThoughtData } from '../../shared/domain/types'
import { Store } from '../db/store'
import { chime } from '../feedback'
import { Act, dayMode, hold, inboxTasks, leftovers, shellsOn, todayTasks, unlocked, type Game } from '../model'
import { nav } from '../nav'
import { DISTRACTIONS, FOX, OBSTACLES, SHELLS, type Obstacle } from '../texts/ru'
import { DatePick } from './DatePick'
import { Chips, Empty, Field, Icon, PickerInput, Sheet } from './ui'

// ——— Трюм: всё из головы ———

type Choice = 'today' | 'tomorrow' | 'occasion' | 'someday' | 'important'

const CHOICES: { v: Choice; label: string; shell?: boolean }[] = [
  { v: 'today', label: 'Сегодня', shell: true },
  { v: 'tomorrow', label: 'Завтра', shell: true },
  { v: 'occasion', label: 'По случаю', shell: true },
  { v: 'someday', label: 'Когда-нибудь' },
  { v: 'important', label: 'Важно не забыть' },
]

function HoldItem({ title, sub, children, onOpen }: { title: string; sub?: string; children?: React.ReactNode; onOpen?: () => void }) {
  const body = (
    <>
      <span className="item-title">{title}</span>
      {sub && <span className="item-sub">{sub}</span>}
    </>
  )
  return (
    <div className="item">
      {onOpen ? <button className="item-text" onClick={onOpen}>{body}</button> : <span className="item-text static">{body}</span>}
      {children}
    </div>
  )
}

const edit = (id: string) => () => nav.open({ kind: 'entry', id })

export function InboxSheet({ g }: { g: Game }) {
  const [text, setText] = useState('')
  const [choice, setChoice] = useState<Choice>()
  const [occDate, setOccDate] = useState('')
  const [occText, setOccText] = useState('')
  const [impDate, setImpDate] = useState<string | null>(g.today)
  const [impTime, setImpTime] = useState('')
  const [draft, setDraft] = useState(() => crypto.randomUUID())
  const shells = shellsOn(g)
  const groups = hold(g)
  const old = groups.open.filter((t) => diffDays(g.today, t.data.created) > 30)
  const undated = inboxTasks(g).filter((t) => !t.data.later)
  const later = inboxTasks(g).filter((t) => t.data.later)
  const occasionMissing = choice === 'occasion' && !occDate && !occText.trim()

  const save = async (force?: Choice) => {
    const c = force ?? choice
    if (!text.trim() || (c === 'occasion' && !occDate && !occText.trim())) return
    const first = !g.thoughts.some((t) => t.data.lane === 'shell' || t.data.lane === 'occasion')
    if (c === 'today') await Act.addEntry(text, 'shell', { shownFrom: g.today })
    else if (c === 'tomorrow') await Act.addEntry(text, 'shell', { shownFrom: addDays(g.today, 1) })
    else if (c === 'occasion') await Act.addEntry(text, 'occasion', { shownFrom: occDate || undefined, occasion: occText.trim() || undefined })
    else if (c === 'someday') await Act.addEntry(text, 'someday')
    else if (c === 'important') {
      await Act.important(draft, text, impDate, impTime)
      setDraft(crypto.randomUUID())
      nav.toast('Добавлено в дела.')
    } else await Act.addEntry(text, 'hold')
    if (first && (c === 'today' || c === 'tomorrow' || c === 'occasion')) nav.toast(SHELLS.first)
    setText('')
    setChoice(undefined)
    setOccDate('')
    setOccText('')
    setImpTime('')
    chime(true)
  }

  const label = { today: 'Ракушка на сегодня', tomorrow: 'Ракушка на завтра', occasion: 'По случаю', someday: 'Когда-нибудь', important: 'Добавить дело' }

  return (
    <Sheet title="Трюм">
      <form className="capture" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <div className="field">
          <label htmlFor="capture-text">Запись</label>
          <input
            id="capture-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={SHELLS.placeholder}
            autoFocus
            maxLength={300}
            enterKeyHint="done"
            onKeyDown={(e) => {
              // Shift+Enter — ракушка на сегодня, Enter — в Трюм (или с выбранным вариантом).
              if (e.key === 'Enter' && e.shiftKey && shells) {
                e.preventDefault()
                void save('today')
              }
            }}
          />
        </div>
        <div className="chips capture-choices" role="radiogroup" aria-label="Куда положить">
          {CHOICES.filter((c) => shells || !c.shell).map((c) => (
            <button key={c.v} type="button" role="radio" aria-checked={choice === c.v} className={`chip${choice === c.v ? ' on' : ''}`} onClick={() => setChoice(choice === c.v ? undefined : c.v)}>
              {c.label}
            </button>
          ))}
        </div>
        {!choice && <p className="hint">Без выбора — в Трюм, разберём потом.{shells ? ' На компьютере: Enter — в Трюм, Shift+Enter — ракушка на сегодня.' : ''}</p>}
        {(choice === 'today' || choice === 'tomorrow') && <p className="hint">Мелочь будет видна три дня. Не дошли руки — её тихо унесёт в Трюм.</p>}
        {choice === 'occasion' && (
          <div className="sub-form">
            <p className="hint">{SHELLS.occasionHint}</p>
            <PickerInput type="date" min={g.today} value={occDate} onChange={setOccDate} placeholder="Дата — по желанию" label="Дата случая" />
            <Field label="Или случай" value={occText} onChange={setOccText} placeholder="Когда будет свободный вечер" />
          </div>
        )}
        {choice === 'important' && (
          <div className="sub-form">
            <p className="hint">{SHELLS.importantHint}</p>
            <DatePick today={g.today} value={impDate} onChange={setImpDate} />
            <PickerInput type="time" value={impTime} onChange={setImpTime} placeholder="Время — по желанию" label="Время" />
          </div>
        )}
        <button className="btn primary block" type="submit" disabled={!text.trim() || occasionMissing}>{choice ? label[choice] : 'В Трюм'}</button>
      </form>

      {groups.open.length > 0 && (
        <>
          <h3 className="list-title">Записано</h3>
          {groups.open.slice(-6).reverse().map((t) => <HoldItem key={t.id} title={t.data.text} onOpen={edit(t.id)} />)}
          <div className="row wrap">
            {unlocked(g, 'sort') ? (
              <button className="btn primary" onClick={() => nav.open({ kind: 'sort' })}>Разобрать по одной</button>
            ) : (
              <button className="btn" onClick={async () => { await Act.unlock(g, 'sort'); nav.open({ kind: 'sort' }) }}>Разобрать сейчас (разбор откроется на 3-й день)</button>
            )}
            {old.length > 0 && (
              <button className="btn ghost" onClick={async () => { for (const t of old) await Act.release(t.id, g.today); nav.toast(SHELLS.released) }}>
                Отпустить записанное больше месяца назад
              </button>
            )}
          </div>
        </>
      )}

      {groups.shells.length > 0 && (
        <>
          <h3 className="list-title">Ракушки</h3>
          {groups.shells.map((t) => (
            <HoldItem key={t.id} title={t.data.text} onOpen={edit(t.id)} sub={t.data.shownFrom && t.data.shownFrom > g.today ? `появится ${t.data.shownFrom === addDays(g.today, 1) ? 'завтра' : t.data.shownFrom}` : undefined}>
              <button className="btn small" onClick={() => Act.shellDone(t.id, g.today)}>Сделано</button>
            </HoldItem>
          ))}
        </>
      )}

      {groups.occasion.length > 0 && (
        <>
          <h3 className="list-title">По случаю</h3>
          {groups.occasion.map((t) => (
            <HoldItem key={t.id} title={t.data.text} onOpen={edit(t.id)} sub={[t.data.shownFrom, t.data.occasion].filter(Boolean).join(' · ')}>
              <button className="btn small" onClick={() => Act.shellToToday(t.id, g.today)}>На сегодня</button>
            </HoldItem>
          ))}
        </>
      )}

      {(groups.someday.length > 0 || later.length > 0) && (
        <>
          <h3 className="list-title">Когда-нибудь</h3>
          {groups.someday.map((t) => (
            <HoldItem key={t.id} title={t.data.text} onOpen={edit(t.id)}>
              {shells && <button className="btn small" onClick={() => Act.shellToToday(t.id, g.today)}>На сегодня</button>}
            </HoldItem>
          ))}
          {later.map((t) => (
            <HoldItem key={t.id} title={t.data.title} onOpen={() => nav.open({ kind: 'task', id: t.id })}>
              <button className="btn small" onClick={() => Act.moveTask(t.id, g.today)}>В сегодня</button>
            </HoldItem>
          ))}
        </>
      )}

      {undated.length > 0 && (
        <>
          <h3 className="list-title">Дела без даты</h3>
          {undated.map((t) => (
            <HoldItem key={t.id} title={t.data.title} sub="На этой неделе" onOpen={() => nav.open({ kind: 'task', id: t.id })}>
              <button className="btn small" onClick={() => Act.moveTask(t.id, g.today)}>В сегодня</button>
            </HoldItem>
          ))}
        </>
      )}

      {groups.drifted.length > 0 && (
        <>
          <h3 className="list-title">{SHELLS.drifted}</h3>
          <p className="hint">{SHELLS.driftedHint}</p>
          {groups.drifted.map((t) => (
            <HoldItem key={t.id} title={t.data.text} onOpen={edit(t.id)}>
              <button className="btn small" onClick={() => Act.shellToToday(t.id, g.today)}>На сегодня</button>
            </HoldItem>
          ))}
          {!unlocked(g, 'journal') && (
            <button className="btn ghost block" onClick={async () => { await Act.releaseDrifted(g); nav.toast(SHELLS.released) }}>{SHELLS.releaseAll}</button>
          )}
        </>
      )}

      {groups.released.length > 0 && (
        <details className="released">
          <summary>Отпущенное — можно вернуть в течение месяца</summary>
          {groups.released.map((t) => (
            <HoldItem key={t.id} title={t.data.text}>
              <button className="btn small ghost" onClick={() => Act.restore(t.id)}>Вернуть</button>
            </HoldItem>
          ))}
        </details>
      )}
    </Sheet>
  )
}

/** Правка записи Трюма или ракушки: текст, куда положить, отпустить. */
export function EntrySheet({ g, id }: { g: Game; id: string }) {
  const t = g.thoughts.find((x) => x.id === id)
  const initial: Choice | 'hold' = !t
    ? 'hold'
    : t.data.lane === 'someday'
      ? 'someday'
      : t.data.lane === 'occasion'
        ? 'occasion'
        : t.data.lane === 'shell'
          ? t.data.shownFrom && t.data.shownFrom > g.today ? 'tomorrow' : 'today'
          : 'hold'
  const [text, setText] = useState(t?.data.text ?? '')
  const [choice, setChoice] = useState<Choice | 'hold'>(initial)
  const [occDate, setOccDate] = useState(t?.data.lane === 'occasion' ? (t.data.shownFrom ?? '') : '')
  const [occText, setOccText] = useState(t?.data.occasion ?? '')
  const [impDate, setImpDate] = useState<string | null>(g.today)
  const [impTime, setImpTime] = useState('')
  if (!t) return null
  const shells = shellsOn(g)
  const options: { v: Choice | 'hold'; label: string }[] = [{ v: 'hold', label: 'В Трюм' }, ...CHOICES.filter((c) => shells || !c.shell)]
  const bad = !text.trim() || (choice === 'occasion' && !occDate && !occText.trim())

  const save = async () => {
    if (bad) return
    const title = text.trim()
    if (choice === 'important') {
      await Act.important(t.id, title, impDate, impTime, t)
      nav.close()
      nav.toast('Теперь это обычное дело.')
      return
    }
    // Срок в три дня не начинается заново, если место не меняли.
    const part: Partial<ThoughtData> =
      choice === initial && choice !== 'occasion'
        ? { text: title }
        : choice === 'hold'
          ? { text: title, lane: 'hold', shownFrom: undefined, occasion: undefined }
          : choice === 'today'
            ? { text: title, lane: 'shell', shownFrom: g.today, occasion: undefined }
            : choice === 'tomorrow'
              ? { text: title, lane: 'shell', shownFrom: addDays(g.today, 1), occasion: undefined }
              : choice === 'someday'
                ? { text: title, lane: 'someday', shownFrom: undefined, occasion: undefined }
                : { text: title, lane: 'occasion', shownFrom: occDate || undefined, occasion: occText.trim() || undefined }
    await Store.patch<ThoughtData>(t.id, part)
    nav.close()
  }

  return (
    <Sheet title="Запись">
      <form onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Field label="Текст" value={text} onChange={setText} />
        <p className="label">Куда</p>
        <div className="chips" role="radiogroup" aria-label="Куда положить">
          {options.map((c) => (
            <button key={c.v} type="button" role="radio" aria-checked={choice === c.v} className={`chip${choice === c.v ? ' on' : ''}`} onClick={() => setChoice(c.v)}>
              {c.label}
            </button>
          ))}
        </div>
        {choice === 'occasion' && (
          <div className="sub-form">
            <p className="hint">{SHELLS.occasionHint}</p>
            <PickerInput type="date" min={g.today} value={occDate} onChange={setOccDate} placeholder="Дата — по желанию" label="Дата случая" />
            <Field label="Или случай" value={occText} onChange={setOccText} placeholder="Когда будет свободный вечер" />
          </div>
        )}
        {choice === 'important' && (
          <div className="sub-form">
            <p className="hint">{SHELLS.importantHint}</p>
            <DatePick today={g.today} value={impDate} onChange={setImpDate} />
            <PickerInput type="time" value={impTime} onChange={setImpTime} placeholder="Время — по желанию" label="Время" />
          </div>
        )}
        <button className="btn primary block" type="submit" disabled={bad}>Сохранить</button>
      </form>
      <div className="row wrap actions">
        <button className="btn ghost" onClick={async () => { await Act.release(t.id, g.today); nav.close(); nav.toast('Отпущено. Можно вернуть в Трюме в течение месяца.', { label: 'Вернуть', run: () => void Act.restore(t.id) }) }}>
          Отпустить
        </button>
      </div>
    </Sheet>
  )
}

export function SortSheet({ g }: { g: Game }) {
  const queue = hold(g).open
  const th = queue[0]
  const [important, setImportant] = useState<'y' | 'n'>()
  const [urgent, setUrgent] = useState<'y' | 'n'>()
  const [next, setNext] = useState('')
  const [picked, setPicked] = useState<Where>()
  const [goalId, setGoalId] = useState<string>()
  if (!th) {
    return (
      <Sheet title="Разбор">
        <Empty>Трюм пуст. Голова свободна.</Empty>
        <button className="btn primary block" onClick={nav.close}>Хорошо</button>
      </Sheet>
    )
  }
  const reset = () => { setImportant(undefined); setUrgent(undefined); setNext(''); setPicked(undefined); setGoalId(undefined) }
  const finish = (text: string) => {
    reset()
    nav.toast(queue.length > 1 ? `${text}. Дальше следующая.` : `${text}. Трюм разобран.`)
  }
  const suggest: Where | undefined = important === 'y' && urgent === 'y' ? 'today' : important === 'y' ? 'week' : urgent === 'y' ? 'today' : important === 'n' && urgent === 'n' ? 'later' : undefined
  const where = picked ?? suggest
  const goals = g.goals.filter((x) => x.data.status === 'active')
  const goal = goals.find((x) => x.id === goalId)
  const yn = [{ v: 'y' as const, label: 'Да' }, { v: 'n' as const, label: 'Нет' }]
  const places = [
    { v: 'today' as const, label: 'Сегодня' },
    { v: 'week' as const, label: 'На этой неделе' },
    ...(goals.length > 0 ? [{ v: 'goal' as const, label: 'Шаг к цели' }] : []),
    { v: 'later' as const, label: 'Когда-нибудь' },
    ...(shellsOn(g) ? [{ v: 'shell' as const, label: 'Ракушка на сегодня' }] : []),
  ]
  const data: Partial<TaskData> | undefined =
    where === 'today' ? { date: g.today }
    : where === 'week' ? { date: null }
    : where === 'later' ? { date: null, later: true }
    : where === 'goal' && goal ? { goalId: goal.id, chapter: goal.data.chapters.length }
    : undefined
  const save = async () => {
    if (where === 'shell') {
      const text = next.trim() ? `${th.data.text}: ${next.trim()}` : th.data.text
      await Store.patch<ThoughtData>(th.id, { text, lane: 'shell', shownFrom: g.today, occasion: undefined })
      return finish('Теперь это ракушка')
    }
    if (!data || !where) return
    await Act.thoughtToTask(th, { ...data, firstMove: next.trim() || undefined })
    finish(SAVED[where])
  }
  const drop = async () => {
    await Store.remove(th.id)
    finish('Удалено')
  }
  return (
    <Sheet title={`Разбор · осталось ${queue.length}`}>
      <blockquote className="thought">{th.data.text}</blockquote>
      <div className="ask"><span>Важно?</span><Chips label="Важно?" options={yn} value={important} onChange={setImportant} /></div>
      <div className="ask"><span>Срочно?</span><Chips label="Срочно?" options={yn} value={urgent} onChange={setUrgent} /></div>
      <Field label="Первое движение" value={next} onChange={setNext} placeholder="необязательно" hint="Конкретно и физически: «открыть сайт магазина», а не «подарки»." />
      <p className="label">Когда</p>
      <Chips label="Когда" options={places} value={where} onChange={setPicked} />
      {where === 'goal' && (
        <Chips label="Цель" options={goals.map((x) => ({ v: x.id, label: x.data.wish }))} value={goalId} onChange={setGoalId} />
      )}
      <div className="row">
        <button className="btn primary grow" disabled={!data && where !== 'shell'} onClick={save}>Сохранить</button>
        <button className="btn ghost" onClick={drop}>Удалить</button>
      </div>
    </Sheet>
  )
}

type Where = 'today' | 'week' | 'goal' | 'later' | 'shell'
const SAVED: Record<Exclude<Where, 'shell'>, string> = { today: 'В делах на сегодня', week: 'В делах на неделю', goal: 'Шаг к цели', later: 'Отложено на когда-нибудь' }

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

