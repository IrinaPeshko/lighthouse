import { useState } from 'react'
import { BALANCE } from '../../shared/domain/balance'
import { addDays } from '../../shared/domain/dates'
import type { DayMode, HabitData, Rec, TaskData } from '../../shared/domain/types'
import { Chips, Icon, PickerInput } from '../components/ui'
import { Store } from '../db/store'
import { shortDay } from '../components/DatePick'
import { Act, dayHabits, dayMode, dayTasks, isReturning, leftovers, newToday, plannedHabits, season, todayTasks, unlocked, useHour, type Game } from '../model'
import { nav } from '../nav'
import { SceneFor } from '../scene/SceneFor'
import { SandStrip, ShellsRow } from '../components/Shells'
import { FOX, MODES, UNLOCK_TEXT } from '../texts/ru'
import { nextFreshStart } from '../../shared/domain/seasons'
import { focusMinutes, smallTaskLimit } from '../../shared/domain/modes'

const pick = (list: string[], seed: string) => list[seed.split('').reduce((s, c) => s + c.charCodeAt(0), 0) % list.length] ?? ''

function foxLine(g: Game, hour: number, light: number, allDone: boolean): string {
  const mode = dayMode(g)
  if (light >= BALANCE.light.actionCap) return FOX.enough
  if (g.day.scroll) return FOX.closed
  if (allDone && light > 0) return FOX.allDone
  if (mode === 'fog') return FOX.fog
  if (mode === 'full' && hour >= 4 && hour < 18) return FOX.full
  const yesterday = addDays(g.today, -1)
  const shielded = [...g.world.habits.values()].some((st) => st.days.get(yesterday) === 'shield')
  if (shielded && light === 0) return FOX.shield
  if (hour < 4 || hour >= 22.5) return pick(FOX.night, g.today)
  if (hour < 12) return pick(FOX.morning, g.today)
  if (hour >= 18) return pick(FOX.evening, g.today)
  return pick(FOX.day, g.today)
}

const MODE_OPTIONS = (Object.keys(MODES) as DayMode[]).map((v) => ({ v, label: MODES[v].label }))
const ENERGY_OPTIONS: { v: DayMode; label: string }[] = [{ v: 'full', label: 'Есть силы' }, { v: 'normal', label: 'Как обычно' }, { v: 'fog', label: 'Сил мало' }]

export function Today({ g }: { g: Game }) {
  const hour = useHour()
  const mode = dayMode(g)
  const { main, small } = todayTasks(g)
  const habits = plannedHabits(g)
  const light = g.world.light.get(g.today)?.total ?? 0
  const visibleSmall = mode === 'fog' && main ? [] : mode === 'fog' ? small.slice(0, 1) : small
  const undoneHabits = habits.filter((h) => !g.marksToday.has(h.id))
  const hasPlan = !!main || small.length > 0 || habits.length > 0
  const allDone = hasPlan && (!main || !!main.data.done) && small.every((t) => t.data.done) && undoneHabits.length === 0
  const returning = isReturning(g)
  const old = leftovers(g)
  const showMorning = !g.day.morning && !returning && hour >= 4 && hour < 15 && !g.day.scroll
  const showEvening = unlocked(g, 'evening') && !g.day.scroll && (hour >= 18 || hour < 4)
  const fresh = newToday(g)
  const limit = smallTaskLimit(mode)

  return (
    <div className="today">
      <section className="today-hero">
        <SceneFor g={g} hour={hour} />
        <SandStrip g={g} hour={hour} />
        <p className="fox" aria-live="polite">
          <span className="fox-name">Фонарь:</span> {returning ? FOX.returned : foxLine(g, hour, light, allDone)}
        </p>
        {returning ? <ReturnCard g={g} /> : <NowCard g={g} main={main} small={visibleSmall} habits={undoneHabits} />}
      </section>

      <section className="today-list">
        {fresh.length > 0 && (
          <div className="card note">
            <p><span className="fox-name">Фонарь:</span> Сегодня на острове открылось новое.</p>
            {fresh.map((f) => UNLOCK_TEXT[f] && (
              <div key={f} className="unlock-item">
                <p><strong>{UNLOCK_TEXT[f].title}.</strong> {UNLOCK_TEXT[f].text}</p>
                <p className="hint">Где: {UNLOCK_TEXT[f].where}</p>
              </div>
            ))}
          </div>
        )}
        {showMorning && <MorningCard g={g} />}
        {showEvening && (
          <button className="card ritual" onClick={() => nav.open({ kind: 'evening' })}>
            <span>
              <strong>Вечерний свиток</strong>
              <small>Итог дня: куда деть несделанное, главное на завтра, одна удача</small>
            </span>
            <Icon name="journal" />
          </button>
        )}

        {!showMorning && (
          <div className="mode">
            <Chips label="Режим дня" options={MODE_OPTIONS} value={mode} onChange={(m) => Act.setMode(g.today, m)} />
            <p className="hint">{MODES[mode].hint}</p>
          </div>
        )}

        <h3 className="list-title">Главное</h3>
        {main ? (
          <TaskRow g={g} t={main} />
        ) : (
          <button className="add-row" onClick={() => nav.open({ kind: 'task', main: true, date: g.today })}>
            <Icon name="plus" size={18} /> Выбрать главное дело дня
          </button>
        )}

        <h3 className="list-title">
          Малые дела <span className="count">{small.length} из {Math.max(limit, small.length)}</span>
        </h3>
        {visibleSmall.map((t) => <TaskRow key={t.id} g={g} t={t} />)}
        {mode === 'fog' && small.length > visibleSmall.length && <p className="hint">Остальное подождёт до ясного дня.</p>}
        {small.length < limit && mode !== 'fog' && (
          <button className="add-row" onClick={() => nav.open({ kind: 'task', date: g.today })}>
            <Icon name="plus" size={18} /> Малое дело
          </button>
        )}

        <h3 className="list-title">Привычки</h3>
        {habits.length === 0 ? (
          <button className="add-row" onClick={() => nav.open({ kind: 'habit' })}>
            <Icon name="plus" size={18} /> Посадить первую привычку
          </button>
        ) : (
          habits.map((h) => <HabitRow key={h.id} g={g} h={h} mode={mode} />)
        )}

        <ShellsRow g={g} />

        <Ahead g={g} />

        {old.length > 0 && (
          <button className="quiet-link" onClick={() => nav.open({ kind: 'leftovers' })}>
            {old.length === 1 ? 'Одно дело с прошлых дней ждёт решения' : `Дел с прошлых дней: ${old.length}. Решить про каждое`}
          </button>
        )}
      </section>
    </div>
  )
}

function NowCard({ g, main, small, habits }: { g: Game; main?: Rec<TaskData>; small: Rec<TaskData>[]; habits: Rec<HabitData>[] }) {
  const mode = dayMode(g)
  const task = main && !main.data.done ? main : small.find((t) => !t.data.done)
  const habit = habits[0]
  if (!task && !habit) {
    return (
      <div className="card now calm">
        <p className="now-label">Сейчас</p>
        <p className="now-title">Свободно. Можно отдохнуть или выгрузить мысли.</p>
        <div className="row">
          <button className="btn" onClick={() => nav.open({ kind: 'inbox' })}>Записать мысль</button>
        </div>
      </div>
    )
  }
  if (task) {
    return (
      <div className="card now">
        <p className="now-label">Сейчас{task.data.time ? ` · ${task.data.time}` : ''}</p>
        <p className="now-title">{task.data.title}</p>
        <p className="now-move">{task.data.firstMove ? `Первое движение: ${task.data.firstMove}` : 'С чего начнёте в первые 2 минуты?'}</p>
        <div className="row">
          {unlocked(g, 'focus') && (
            <button className="btn primary" onClick={() => nav.overlay({ kind: 'focus', taskId: task.id, minutes: focusMinutes(mode) })}>
              <Icon name="play" size={18} /> Начать
            </button>
          )}
          <button className={`btn${unlocked(g, 'focus') ? '' : ' primary'}`} onClick={() => Act.toggleTask(task, g.today)}>Готово</button>
          {unlocked(g, 'focus') && <button className="btn ghost" onClick={() => nav.open({ kind: 'helper', taskId: task.id })}>Не могу начать</button>}
        </div>
      </div>
    )
  }
  const h = habit as Rec<HabitData>
  return (
    <div className="card now">
      <p className="now-label">Сейчас · привычка</p>
      <p className="now-title">{h.data.anchor} → {mode === 'full' && h.data.full ? h.data.full : h.data.mini}</p>
      {mode === 'fog' && h.data.why && <p className="now-move">Зачем: {h.data.why}</p>}
      <div className="row">
        <button className="btn primary" onClick={() => Act.tapHabit(g, h, mode)}>
          <Icon name="check" size={18} /> {mode === 'full' && h.data.full ? 'Сделал полностью' : 'Сделал минимум'}
        </button>
        {unlocked(g, 'focus') && <button className="btn ghost" onClick={() => nav.open({ kind: 'helper' })}>Не могу начать</button>}
      </div>
    </div>
  )
}

function ReturnCard({ g }: { g: Game }) {
  const h = g.activeHabits[0]
  const [done, setDone] = useState(false)
  if (done) {
    return (
      <div className="card now">
        <p className="now-label">С возвращением · +{BALANCE.light.returnBonus} света</p>
        <p className="now-title">Огонь снова горит. Как продолжим?</p>
        <div className="row wrap">
          <button className="btn primary" onClick={() => setDone(false)}>Продолжить</button>
          <button className="btn" onClick={() => Act.setMode(g.today, 'fog')}>Уменьшить нагрузку</button>
          {leftovers(g).length > 0 && <button className="btn" onClick={() => Act.oldToInbox(g)}>Старые дела — в Трюм</button>}
          {!season(g).pending && (
            <button className="btn" onClick={async () => { const start = nextFreshStart(g.today); await Act.newSeason(g, start); nav.toast(start === g.today ? 'Новый сезон начался.' : 'Новый сезон начнётся в понедельник.') }}>
              Начать новый сезон
            </button>
          )}
        </div>
      </div>
    )
  }
  return (
    <div className="card now">
      <p className="now-label">{FOX.returnStart}</p>
      <p className="now-title">{h ? `${h.data.mini}` : 'Запишите одну мысль, которая крутится в голове'}</p>
      <p className="now-move">Две минуты. Больше сегодня не нужно.</p>
      <div className="row">
        <button
          className="btn primary"
          onClick={async () => {
            if (h) await Act.setMark(h.id, g.today, 'min')
            else nav.open({ kind: 'inbox' })
            setDone(true)
          }}
        >
          <Icon name="check" size={18} /> Сделал
        </button>
      </div>
    </div>
  )
}

function MorningCard({ g }: { g: Game }) {
  const { main } = todayTasks(g)
  const [time, setTime] = useState(main?.data.time ?? '')
  return (
    <div className="card ritual-open">
      <strong>Утро · 1 минута</strong>
      <Chips label="Как сегодня с силами?" options={ENERGY_OPTIONS} value={g.day.mode} onChange={(m) => Act.setMode(g.today, m)} />
      <p className="hint">{g.day.mode ? `${MODES[g.day.mode].label} день. ${MODES[g.day.mode].hint}` : 'Как сегодня с силами? Можно не отвечать — день будет обычным.'}</p>
      {main ? (
        <div className="row wrap center">
          <span className="morning-main">{main.data.title}</span>
          <span className="time">
            <PickerInput type="time" value={time} onChange={setTime} placeholder="Время" label="Время главного дела" />
          </span>
        </div>
      ) : (
        <button className="add-row" onClick={() => nav.open({ kind: 'task', main: true, date: g.today })}>
          <Icon name="plus" size={18} /> Главное дело дня
        </button>
      )}
      <button
        className="btn primary block"
        onClick={async () => {
          if (main && time !== (main.data.time ?? '')) await Store.patch<TaskData>(main.id, { time })
          await Act.setDay(g.today, { morning: true, mode: g.day.mode ?? 'normal' })
        }}
      >
        День собран
      </button>
    </div>
  )
}

export function TaskRow({ g, t }: { g: Game; t: Rec<TaskData> }) {
  const done = !!t.data.done
  return (
    <div className={`item${done ? ' done' : ''}`}>
      <button className={`tick${done ? ' on' : ''}`} onClick={() => Act.toggleTask(t, g.today)} aria-pressed={done} aria-label={`${done ? 'Снять отметку' : 'Отметить'}: ${t.data.title}`}>
        {done && <Icon name="check" size={18} />}
      </button>
      <button className="item-text" onClick={() => nav.open({ kind: 'task', id: t.id })}>
        <span className="item-title">{t.data.title}</span>
        <span className="item-sub">
          {done ? 'Сделано' : [t.data.time, t.data.firstMove && `начать: ${t.data.firstMove}`].filter(Boolean).join(' · ') || 'Нажмите, чтобы добавить первое движение'}
        </span>
      </button>
    </div>
  )
}

function HabitRow({ g, h, mode }: { g: Game; h: Rec<HabitData>; mode: DayMode }) {
  const mark = g.marksToday.get(h.id)
  const st = g.world.habits.get(h.id)
  const next = g.activeHabits.filter((x) => x.data.after === h.id && !g.marksToday.has(x.id)).map((x) => x.data.name)
  const label = mark === 'full' ? 'Полностью' : mark === 'min' ? (h.data.full && mode !== 'fog' ? 'Минимум · ещё касание — полностью' : 'Минимум') : mode === 'fog' ? h.data.mini : `${h.data.mini}${h.data.full ? ` · полностью: ${h.data.full}` : ''}`
  return (
    <div className={`item${mark ? ' done' : ''}`}>
      <button
        className={`tick habit ${mark ?? ''}`}
        onClick={() => Act.tapHabit(g, h, mode)}
        aria-label={`${h.data.name}: ${mark === 'full' ? 'сделано полностью, нажмите чтобы снять' : mark === 'min' ? (h.data.full && mode !== 'fog' ? 'минимум, нажмите для полной версии' : 'минимум, нажмите чтобы снять') : 'отметить'}`}
      >
        {mark && <Icon name="check" size={18} />}
      </button>
      <button className="item-text" onClick={() => nav.open({ kind: 'habitCard', id: h.id })}>
        <span className="item-title">{h.data.name}</span>
        <span className="item-sub">
          {h.data.anchor} → {label}
          {st && !mark && st.shieldsLeft > 0 ? ` · щитов: ${st.shieldsLeft}` : ''}
          {next.length > 0 && !mark ? ` · потом: ${next.join(', ')}` : ''}
        </span>
      </button>
    </div>
  )
}

/** Полоса «Впереди»: ближайшая неделя, вход в календарь. */
function Ahead({ g }: { g: Game }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(g.today, i + 1))
  return (
    <>
      <h3 className="list-title">
        Впереди
        <button className="link-btn" onClick={() => nav.calendar()}>Календарь</button>
      </h3>
      <div className="ahead" role="list">
        {days.map((d, i) => {
          const { main, small } = dayTasks(g, d)
          const n = (main ? 1 : 0) + small.length
          const habits = dayHabits(g, d).length
          return (
            <button key={d} role="listitem" className="ahead-day" onClick={() => nav.calendar(d)} aria-label={`${i === 0 ? 'Завтра' : shortDay(d)}: ${main ? `главное — ${main.data.title}, ` : ''}дел ${n}, привычек ${habits}`}>
              <span className="ahead-wd">{i === 0 ? 'Завтра' : shortDay(d)}</span>
              <span className="ahead-main">{main ? main.data.title : n ? `Дел: ${n}` : '—'}</span>
              <span className="ahead-sub">{main && n > 1 ? `ещё ${n - 1} · ` : ''}привычек {habits}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}
