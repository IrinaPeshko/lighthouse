import { useEffect, useState } from 'react'
import { smallTaskLimit } from '../../shared/domain/modes'
import { addDays, weekday, weekStart, type LocalDate } from '../../shared/domain/dates'
import type { DayState } from '../../shared/domain/habit'
import type { HabitData, Rec, TaskData } from '../../shared/domain/types'
import { Empty, Icon } from '../components/ui'
import { Act, dayHabits, dayMode, dayTasks, type Game } from '../model'
import { nav, useNav } from '../nav'

const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const WD_LONG = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье']

const monthOf = (d: LocalDate) => d.slice(0, 7)
const dayLabel = (d: LocalDate) => `${Number(d.slice(8))} ${MONTHS_GEN[Number(d.slice(5, 7)) - 1]}, ${WD_LONG[weekday(d)]}`

function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const t = (y ?? 2026) * 12 + (m ?? 1) - 1 + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}

/** Календарь: прошлое показывает зажжённые дни, будущее — планы. День можно открыть и поправить. */
export function CalendarScreen({ g }: { g: Game }) {
  const { calendarDate } = useNav()
  const [selected, setSelected] = useState<LocalDate>(calendarDate ?? g.today)
  const [month, setMonth] = useState(monthOf(calendarDate ?? g.today))
  useEffect(() => {
    if (calendarDate) {
      setSelected(calendarDate)
      setMonth(monthOf(calendarDate))
    }
  }, [calendarDate])

  // На узком экране план дня ниже сетки: после выбора показываем его.
  const pick = (d: LocalDate) => {
    setSelected(d)
    if (monthOf(d) !== month) setMonth(monthOf(d))
    if (window.matchMedia('(max-width: 899px)').matches) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      requestAnimationFrame(() => document.querySelector('.day-panel')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }))
    }
  }

  const first = `${month}-01`
  const start = weekStart(first)
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i)).filter((d, i) => i < 35 || monthOf(d) === month || monthOf(addDays(start, 35)) === month)
  const [y, m] = month.split('-').map(Number)

  return (
    <div className="screen calendar">
      <header className="screen-head">
        <h1>Календарь</h1>
        <button className="btn" onClick={() => { setSelected(g.today); setMonth(monthOf(g.today)) }}>Сегодня</button>
      </header>
      <p className="lead">Прошлые дни показывают огни, будущие — планы. Нажмите на день, чтобы посмотреть и поправить.</p>

      <div className="cal-layout">
        <section className="card cal-card">
          <div className="cal-head">
            <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Предыдущий месяц"><Icon name="back" /></button>
            <h2>{MONTHS[(m ?? 1) - 1]} {y}</h2>
            <button className="icon-btn flip" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Следующий месяц"><Icon name="back" /></button>
          </div>
          <div className="cal-grid" role="grid" aria-label={`${MONTHS[(m ?? 1) - 1]} ${y}`}>
            {WD.map((w) => <span key={w} className="cal-wd" aria-hidden="true">{w}</span>)}
            {cells.map((d) => <DayCell key={d} g={g} d={d} inMonth={monthOf(d) === month} selected={d === selected} onSelect={() => pick(d)} />)}
          </div>
          <p className="hint cal-legend">
            <span className="cal-dot lit" /> огонь горел · <span className="cal-bar" /> главное дело · число — дела дня
          </p>
        </section>

        <DayPanel g={g} d={selected} />
      </div>
    </div>
  )
}

function DayCell({ g, d, inMonth, selected, onSelect }: { g: Game; d: LocalDate; inMonth: boolean; selected: boolean; onSelect: () => void }) {
  const lit = !!g.world.light.get(d)?.active
  const { main, small } = dayTasks(g, d)
  const count = (main ? 1 : 0) + small.length
  const past = d < g.today
  const parts = [dayLabel(d), lit ? 'огонь горел' : '', main ? `главное: ${main.data.title}` : '', count ? `дел: ${count}` : ''].filter(Boolean)
  return (
    <button
      role="gridcell"
      aria-selected={selected}
      aria-label={parts.join(', ')}
      className={`cal-day${inMonth ? '' : ' out'}${d === g.today ? ' today' : ''}${selected ? ' sel' : ''}${past ? ' past' : ''}`}
      onClick={onSelect}
    >
      <span className="cal-num">{Number(d.slice(8))}</span>
      <span className="cal-marks" aria-hidden="true">
        {lit && <span className="cal-dot lit" />}
        {main && !past && <span className="cal-bar" />}
        {count > 0 && !past && <span className="cal-count">{count}</span>}
      </span>
    </button>
  )
}

const STATE_LABEL: Partial<Record<DayState, string>> = { full: 'полностью', min: 'минимум', shield: 'прикрыт щитом', miss: 'не было', repaired: 'починено', rest: 'по плану', off: 'не по плану' }

function DayPanel({ g, d }: { g: Game; d: LocalDate }) {
  const { main, small } = dayTasks(g, d)
  const habits = dayHabits(g, d)
  const past = d < g.today
  const future = d > g.today
  const light = g.world.light.get(d)
  const limit = smallTaskLimit(d === g.today ? dayMode(g) : undefined)
  const full = small.filter((t) => !t.data.done).length >= limit
  return (
    <section className="card day-panel" aria-live="polite">
      <h2>{d === g.today ? 'Сегодня' : dayLabel(d)}</h2>
      {d === g.today && <p className="stats">{dayLabel(d)}</p>}
      {past && <p className="stats">{light?.active ? `Огонь горел · ${light.total} света` : 'Огонь в этот день не зажигали — это нормально.'}</p>}

      <h3 className="list-title">Главное</h3>
      {main ? <PlanRow g={g} t={main} d={d} /> : past ? <Empty>Не было.</Empty> : (
        <button className="add-row" onClick={() => nav.open({ kind: 'task', main: true, date: d })}><Icon name="plus" size={18} /> Главное дело на этот день</button>
      )}

      <h3 className="list-title">Малые дела <span className="count">{small.length}</span></h3>
      {small.map((t) => <PlanRow key={t.id} g={g} t={t} d={d} />)}
      {!past && (
        full
          ? <p className="hint">На этот день уже {limit} малых дел{limit < 5 ? 'а' : ''}. Меньше выбор — легче начать; может, другой день?</p>
          : <button className="add-row" onClick={() => nav.open({ kind: 'task', date: d })}><Icon name="plus" size={18} /> Малое дело</button>
      )}
      {past && small.length === 0 && <Empty>Дел не было.</Empty>}

      <h3 className="list-title">Привычки</h3>
      {habits.length === 0 ? <Empty>{future ? 'По плану привычек нет.' : 'Привычек в этот день не было.'}</Empty> : habits.map((h) => <HabitPlanRow key={h.id} g={g} h={h} d={d} />)}
      {future && habits.some((h) => h.data.after) && <p className="hint">Привычки «после другой» появятся, если та случится в этот день.</p>}
      {d === g.today && <button className="btn block" onClick={() => nav.tab('today')}>Открыть «Сегодня»</button>}
    </section>
  )
}

function PlanRow({ g, t, d }: { g: Game; t: Rec<TaskData>; d: LocalDate }) {
  const done = !!t.data.done
  const canTick = d <= g.today
  return (
    <div className={`item${done ? ' done' : ''}`}>
      {canTick ? (
        <button className={`tick${done ? ' on' : ''}`} onClick={() => Act.toggleTask(t, g.today)} aria-pressed={done} aria-label={`${done ? 'Снять отметку' : 'Отметить'}: ${t.data.title}`}>
          {done && <Icon name="check" size={18} />}
        </button>
      ) : (
        <span className="tick planned" aria-hidden="true" />
      )}
      <button className="item-text" onClick={() => nav.open({ kind: 'task', id: t.id })}>
        <span className="item-title">{t.data.title}</span>
        <span className="item-sub">{done ? 'Сделано' : [t.data.time, t.data.firstMove && `начать: ${t.data.firstMove}`].filter(Boolean).join(' · ') || 'Нажмите, чтобы изменить или перенести'}</span>
      </button>
    </div>
  )
}

function HabitPlanRow({ g, h, d }: { g: Game; h: Rec<HabitData>; d: LocalDate }) {
  const mark = g.marksByDate.get(d)?.get(h.id)
  const state = g.world.habits.get(h.id)?.days.get(d)
  const future = d > g.today
  if (future) {
    return (
      <div className="item">
        <span className="tick planned" aria-hidden="true" />
        <span className="item-text static">
          <span className="item-title">{h.data.name}</span>
          <span className="item-sub">{h.data.anchor} → {h.data.mini}</span>
        </span>
      </div>
    )
  }
  // Прошлые отметки можно исправить: свет и рост честно пересчитаются.
  const next = !mark ? 'min' : mark === 'min' && h.data.full ? 'full' : null
  return (
    <div className={`item${mark ? ' done' : ''}`}>
      <button className={`tick habit ${mark ?? ''}`} onClick={() => Act.setMark(h.id, d, next)} aria-label={`${h.data.name}: ${mark ? STATE_LABEL[mark] : 'отметить'}`}>
        {mark && <Icon name="check" size={18} />}
      </button>
      <span className="item-text static">
        <span className="item-title">{h.data.name}</span>
        <span className="item-sub">{mark ? STATE_LABEL[mark] : state ? STATE_LABEL[state] : ''}</span>
      </span>
    </div>
  )
}
