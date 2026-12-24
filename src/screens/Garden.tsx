import { useState } from 'react'
import { BALANCE } from '../../shared/domain/balance'
import { addDays, diffDays, weekday } from '../../shared/domain/dates'
import { isAnchored, ratingDue, STAGE_NAMES, type DayState, type HabitStats } from '../../shared/domain/habit'
import type { HabitData, Rec } from '../../shared/domain/types'
import { Empty, Field, Icon, Meter, Sheet } from '../components/ui'
import { Act, type Game } from '../model'
import { nav } from '../nav'
import { HABIT_EXAMPLES, STAGE_LINE } from '../texts/ru'

const DAY_NAMES = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

function Plant({ stage }: { stage: number }) {
  const leaf = 'var(--moss)'
  return (
    <svg viewBox="0 0 60 60" className="plant" aria-hidden="true">
      <ellipse cx="30" cy="54" rx="20" ry="4" fill="var(--soil)" />
      {stage === 0 && <path d="M30 54v-6M30 50c3-3 6-3 7-2" stroke={leaf} strokeWidth="2.5" fill="none" strokeLinecap="round" />}
      {stage === 1 && (
        <g>
          <path d="M30 54V38" stroke="var(--bark)" strokeWidth="2.5" />
          <ellipse cx="24" cy="40" rx="7" ry="3.5" fill={leaf} transform="rotate(-25 24 40)" />
          <ellipse cx="36" cy="36" rx="7" ry="3.5" fill={leaf} transform="rotate(25 36 36)" />
        </g>
      )}
      {stage === 2 && (
        <g fill={leaf}>
          <circle cx="21" cy="44" r="10" />
          <circle cx="39" cy="44" r="10" />
          <circle cx="30" cy="36" r="11" />
        </g>
      )}
      {stage >= 3 && (
        <g>
          {(stage === 3 ? [[30, 1]] : [[17, 0.7], [43, 0.75], [30, 1]]).map(([x, s]) => (
            <g key={x} transform={`translate(${x} 54) scale(${s})`}>
              <path d="M0 0v-12" stroke="var(--bark)" strokeWidth="3.5" />
              <path d="M0 -46L-14 -10H14Z" fill={leaf} />
            </g>
          ))}
        </g>
      )}
    </svg>
  )
}

const DOT_LABEL: Record<DayState, string> = { full: 'полностью', min: 'минимум', shield: 'прикрыт щитом', miss: 'пропуск', repaired: 'пропуск починен', rest: 'сегодня', off: 'не по плану' }

/** Ритм за 28 дней. Форма передаёт состояние: круг — сделано, щит — прикрыт, кольцо — пропуск. */
function Rhythm({ st, today }: { st: HabitStats; today: string }) {
  const days = Array.from({ length: 28 }, (_, i) => addDays(today, i - 27))
  return (
    <div className="rhythm" role="list" aria-label="Ритм за 28 дней">
      {days.map((d) => {
        const s = st.days.get(d)
        return <span key={d} role="listitem" className={`dot ${s ?? 'none'}`} title={`${d}: ${s ? DOT_LABEL[s] : 'ещё не было'}`} aria-label={`${d}: ${s ? DOT_LABEL[s] : 'ещё не было'}`} />
      })}
    </div>
  )
}

export function Garden({ g }: { g: Game }) {
  const growing = g.activeHabits.filter((h) => !isAnchored(g.world.habits.get(h.id)?.strength ?? 0, ratingsOf(g, h.id)))
  const grove = g.activeHabits.filter((h) => !growing.includes(h))
  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Сад</h1>
        <button className="btn" onClick={() => nav.open({ kind: 'habit' })}><Icon name="plus" size={18} /> Привычка</button>
      </header>
      <p className="lead">Семя становится рощей от повторений, а не от дней подряд. Пропуск ничего не обнуляет.</p>
      {g.activeHabits.length === 0 && <Empty>Сад пока пуст. Посадите одну маленькую привычку: якорь и минимум на минуту.</Empty>}
      <div className="cards">
        {growing.map((h) => <HabitCardView key={h.id} g={g} h={h} />)}
      </div>
      {grove.length > 0 && (
        <>
          <h2 className="section">Роща · закреплённые</h2>
          <div className="cards">{grove.map((h) => <HabitCardView key={h.id} g={g} h={h} />)}</div>
        </>
      )}
      {g.habits.some((h) => h.data.released) && (
        <p className="hint">Отпущенные привычки остаются в истории острова: {g.habits.filter((h) => h.data.released).map((h) => h.data.name).join(', ')}.</p>
      )}
    </div>
  )
}

const parentName = (g: Game, h: Rec<HabitData>) => {
  const p = h.data.after ? g.habits.find((x) => x.id === h.data.after && !x.data.released) : undefined
  return p?.data.name
}

const ratingsOf = (g: Game, habitId: string) => g.ratings.filter((r) => r.data.habitId === habitId).map((r) => r.data.value)

function HabitCardView({ g, h }: { g: Game; h: Rec<HabitData> }) {
  const st = g.world.habits.get(h.id)
  if (!st) return null
  const struggling = st.rhythm.of >= 6 && st.rhythm.done / st.rhythm.of < 0.5 && diffDays(g.today, h.data.created) >= 14
  const lastRating = g.ratings.filter((r) => r.data.habitId === h.id).at(-1)?.data.date
  const askRating = ratingDue(h.data, lastRating, g.today) && st.reps >= 7
  const paused = (h.data.pauses ?? []).some((p) => !p.to)
  return (
    <article className="card habit-card">
      <button className="habit-head" onClick={() => nav.open({ kind: 'habitCard', id: h.id })}>
        <Plant stage={st.stage} />
        <span>
          <strong>{h.data.name}</strong>
          <small>{STAGE_NAMES[st.stage]}{paused ? ' · на паузе' : ''}</small>
        </span>
      </button>
      <p className="if-then">Если <em>{h.data.anchor.toLowerCase()}</em>, то <em>{h.data.mini.toLowerCase()}</em></p>
      <Meter value={st.strength / 100} label={`Сила привычки ${Math.round(st.strength)} из 100`} />
      <p className="stats">Сделано {st.rhythm.done} из {st.rhythm.of} за 28 дней · повторений {st.reps} · щитов {st.shieldsLeft} из {st.shieldsPerWeek}</p>
      <Rhythm st={st} today={g.today} />
      {askRating && <AutoRating g={g} h={h} />}
      {struggling && (
        <div className="note">
          <p>Привычка пока не идёт — это нормально. Поменяем одно: уменьшить минимум, сменить якорь, поправить среду или честно отпустить.</p>
          <button className="btn small" onClick={() => nav.open({ kind: 'habit', id: h.id })}>Поправить</button>
        </div>
      )}
    </article>
  )
}

function AutoRating({ g, h }: { g: Game; h: Rec<HabitData> }) {
  return (
    <div className="note">
      <p>Насколько «{h.data.name}» происходит само собой?</p>
      <div className="scale">
        {[1, 2, 3, 4, 5, 6, 7].map((v) => (
          <button key={v} className="chip" onClick={() => Act.rate(h.id, g.today, v)} aria-label={`${v} из 7`}>{v}</button>
        ))}
      </div>
      <p className="hint">1 — каждый раз усилие, 7 — делаю, не задумываясь.</p>
    </div>
  )
}

export function HabitDetailSheet({ g, id }: { g: Game; id: string }) {
  const h = g.habits.find((x) => x.id === id)
  const st = h && g.world.habits.get(h.id)
  if (!h || !st) return null
  const mark = g.marksToday.get(h.id)
  const paused = (h.data.pauses ?? []).some((p) => !p.to)
  const togglePause = () => {
    const pauses = [...(h.data.pauses ?? [])]
    if (paused) pauses[pauses.length - 1] = { ...pauses[pauses.length - 1]!, to: g.today }
    else pauses.push({ from: g.today })
    void Act.saveHabit({ ...h.data, pauses }, h.id)
  }
  return (
    <Sheet title={h.data.name}>
      <div className="habit-detail">
        <Plant stage={st.stage} />
        <div>
          <p><strong>{STAGE_NAMES[st.stage]}</strong> · {STAGE_LINE[st.stage]}</p>
          <p className="hint">Сила {Math.round(st.strength)} из 100. До рощи обычно около двух месяцев повторений, у каждого по-своему.</p>
        </div>
      </div>
      <p className="if-then">Если <em>{h.data.anchor.toLowerCase()}</em>, то <em>{h.data.mini.toLowerCase()}</em>{h.data.full ? <> (полностью: {h.data.full})</> : null}</p>
      {h.data.why && <p>Зачем: {h.data.why}</p>}
      {h.data.env && <p>Заранее: {h.data.env}</p>}
      <p className="hint">
        {parentName(g, h)
          ? `Дни: когда был «${parentName(g, h)}». Перенесли — привычка переедет следом; не было — её не ждут.`
          : `Дни: ${(h.data.schedule.at(-1)?.days ?? []).map((d) => DAY_NAMES[d]).join(', ')}`}
      </p>
      <h3 className="list-title">Сегодня</h3>
      <div className="row wrap">
        <button className={`btn${mark === 'min' ? ' primary' : ''}`} onClick={() => Act.setMark(h.id, g.today, mark === 'min' ? null : 'min')}>Минимум</button>
        {h.data.full && <button className={`btn${mark === 'full' ? ' primary' : ''}`} onClick={() => Act.setMark(h.id, g.today, mark === 'full' ? null : 'full')}>Полностью</button>}
        <button className="btn ghost" onClick={() => Act.setMark(h.id, addDays(g.today, -1), g.world.habits.get(h.id)?.days.get(addDays(g.today, -1)) === 'min' ? null : 'min')}>Отметить вчера</button>
      </div>
      <Rhythm st={st} today={g.today} />
      <div className="row wrap actions">
        <button className="btn" onClick={() => nav.open({ kind: 'habit', id: h.id })}>Изменить</button>
        <button className="btn" onClick={togglePause}>{paused ? 'Снять с паузы' : 'Пауза'}</button>
        <button className="btn ghost" onClick={() => { void Act.saveHabit({ ...h.data, released: g.today }, h.id); nav.close(); nav.toast('Привычка отпущена. Её деревья остаются в истории.') }}>Отпустить</button>
      </div>
    </Sheet>
  )
}

export function HabitSheet({ g, id }: { g: Game; id?: string }) {
  const h = id ? g.habits.find((x) => x.id === id) : undefined
  const [name, setName] = useState(h?.data.name ?? '')
  const [anchor, setAnchor] = useState(h?.data.anchor ?? '')
  const [mini, setMini] = useState(h?.data.mini ?? '')
  const [full, setFull] = useState(h?.data.full ?? '')
  const [env, setEnv] = useState(h?.data.env ?? '')
  const [why, setWhy] = useState(h?.data.why ?? '')
  const [days, setDays] = useState<number[]>(h?.data.schedule.at(-1)?.days ?? [0, 1, 2, 3, 4, 5, 6])
  const [asked, setAsked] = useState(false)
  const [after, setAfter] = useState<string | undefined>(h?.data.after)
  // Якорем может быть любая другая живая привычка, если цепочка не замкнётся в круг.
  const parents = g.activeHabits.filter((x) => x.id !== h?.id && (!h || g.world.planner.canChain(h.id, x.id)))
  const parent = parents.find((x) => x.id === after)

  const firstWeek = diffDays(g.today, g.settings.created) < 7
  const growing = g.activeHabits.filter((x) => (g.world.habits.get(x.id)?.strength ?? 0) < BALANCE.habit.anchored && !(x.data.pauses ?? []).some((p) => !p.to))
  const limit = firstWeek ? BALANCE.limits.newHabitsFirstWeek : BALANCE.limits.newHabits
  const valid = name.trim() && (parent || anchor.trim()) && mini.trim() && (parent || days.length > 0)

  const save = async () => {
    if (!valid) return
    // При привязке собственные дни берутся у якоря: они нужны, если якорь отпустят.
    const ownDays = parent ? (parent.data.schedule.at(-1)?.days ?? days) : days
    const schedule = h ? [...h.data.schedule] : []
    const lastDays = schedule.at(-1)?.days
    if (!h || JSON.stringify(lastDays) !== JSON.stringify(ownDays)) {
      if (schedule.at(-1)?.from === g.today) schedule.pop()
      schedule.push({ from: g.today, days: [...ownDays].sort() })
    }
    await Act.saveHabit(
      {
        ...(h?.data ?? {}),
        name: name.trim(),
        anchor: parent ? `После «${parent.data.name}»` : anchor.trim(),
        mini: mini.trim(),
        full: full.trim() || undefined,
        env: env.trim() || undefined,
        why: why.trim() || undefined,
        created: h?.data.created ?? g.today,
        schedule,
        after: parent?.id,
        afterFrom: parent ? (h?.data.after === parent.id ? h.data.afterFrom : g.today) : undefined,
      },
      h?.id,
    )
    nav.close()
    if (!h) nav.toast(env.trim() ? `Посажено. Подготовьте сейчас: ${env.trim().toLowerCase()}.` : 'Посажено. Первое повторение можно сделать уже сегодня.')
  }

  if (!h && growing.length >= limit && !asked) {
    return (
      <Sheet title="Что поставим на паузу?">
        <p>{firstWeek ? 'В первую неделю лучше растить одну привычку.' : `Сейчас растут ${growing.length} новые привычки.`} Чем меньше одновременно, тем выше шанс, что приживутся.</p>
        {growing.map((x) => (
          <div className="item" key={x.id}>
            <span className="item-text static"><span className="item-title">{x.data.name}</span></span>
            <button className="btn small" onClick={() => Act.saveHabit({ ...x.data, pauses: [...(x.data.pauses ?? []), { from: g.today }] }, x.id)}>На паузу</button>
          </div>
        ))}
        <button className="btn ghost block" onClick={() => setAsked(true)}>Всё равно добавить</button>
      </Sheet>
    )
  }

  return (
    <Sheet title={h ? 'Изменить привычку' : 'Новая привычка'}>
      {!h && (
        <div className="chips examples" aria-label="Примеры">
          {HABIT_EXAMPLES.map((e) => (
            <button key={e.name} className="chip" onClick={() => { setName(e.name); setAnchor(e.anchor); setMini(e.mini); setFull(e.full); setEnv(e.env); setWhy(e.why) }}>{e.name}</button>
          ))}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Field label="Название" value={name} onChange={setName} placeholder="Растяжка" />
        {parents.length > 0 && (
          <>
            <p className="label">Якорь: если…</p>
            <div className="chips" role="radiogroup" aria-label="Вид якоря">
              <button type="button" role="radio" aria-checked={!parent} className={`chip${!parent ? ' on' : ''}`} onClick={() => setAfter(undefined)}>Событие или время</button>
              <button type="button" role="radio" aria-checked={!!parent} className={`chip${parent ? ' on' : ''}`} onClick={() => setAfter(parents[0]?.id)}>После другой привычки</button>
            </div>
          </>
        )}
        {parent ? (
          <>
            <div className="chips" role="radiogroup" aria-label="После какой привычки">
              {parents.map((x) => (
                <button type="button" role="radio" key={x.id} aria-checked={x.id === parent.id} className={`chip${x.id === parent.id ? ' on' : ''}`} onClick={() => setAfter(x.id)}>
                  После «{x.data.name}»
                </button>
              ))}
            </div>
            <p className="hint">Дни будут те же, что у «{parent.data.name}». Перенесли — эта привычка переедет следом. Не было «{parent.data.name}» — эту никто не ждёт. На экране «Сегодня» она появится сразу после отметки «{parent.data.name}».</p>
          </>
        ) : (
          <Field label={parents.length ? 'Событие, место или время' : 'Якорь: если…'} value={anchor} onChange={setAnchor} placeholder="После утреннего кофе" hint="Обязательно: событие, место или время, после которого вы это делаете." />
        )}
        <Field label="…то минимум" value={mini} onChange={setMini} placeholder="1 минута растяжки" hint="Должен получаться даже в худший день. Минимум — это полноценный день." />
        <Field label="Полная версия" value={full} onChange={setFull} placeholder="10 минут растяжки" hint="По желанию." />
        {!parent && <>
        <p className="label">Дни</p>
        <div className="chips" role="group" aria-label="Дни недели">
          {DAY_NAMES.map((d, i) => (
            <button type="button" key={d} className={`chip${days.includes(i) ? ' on' : ''}`} aria-pressed={days.includes(i)} onClick={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])}>{d}</button>
          ))}
        </div>
        <p className="hint">Пропуском считается только запланированный день. Щитов в неделю: {days.length >= 6 ? 2 : days.length >= 3 ? 1 : 0}{days.length <= 2 && days.length > 0 ? ', зато день можно перенести внутри недели' : ''}.</p>
        </>}
        <Field label="Что подготовить заранее" value={env} onChange={setEnv} placeholder="Коврик у стола" hint="Один раз, прямо сейчас: положите нужное на виду, чтобы начать было проще." />
        <Field label="Зачем мне это" value={why} onChange={setWhy} placeholder="Чтобы не болела спина" hint="Покажем в трудный день." />
        <button className="btn primary block" type="submit" disabled={!valid}>{h ? 'Сохранить' : 'Посадить'}</button>
        {!valid && <p className="hint">Нужны название, якорь, минимум и {parent ? 'выбранная привычка' : 'хотя бы один день'}: без плана «если — то» привычка не приживается.</p>}
      </form>
      {h && !parent && <p className="hint">Изменение дней действует с сегодняшнего дня, прошлое не пересчитывается. Сегодня {DAY_NAMES[weekday(g.today)]}.</p>}
    </Sheet>
  )
}

