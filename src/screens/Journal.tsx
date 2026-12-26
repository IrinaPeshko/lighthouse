import { useState } from 'react'
import { addDays, diffDays, isoWeek, weekday, weekStart } from '../../shared/domain/dates'
import { weekId, type WeekData } from '../../shared/domain/types'
import { Empty, Field, Meter, Sheet } from '../components/ui'
import { chime } from '../feedback'
import { nextFreshStart, SEASON_WEEKS } from '../../shared/domain/seasons'
import { Act, chaptersDone, diaryUnlocked, hold, season, shadowInfo, type Game } from '../model'
import { nav } from '../nav'
import { CHECK_QUESTIONS, DIARY, FINDS, SHELLS, WEEK_QUESTIONS } from '../texts/ru'

const WD = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье']

function LightBars({ g }: { g: Game }) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(g.today, i - 13))
  const max = Math.max(60, ...days.map((d) => g.world.light.get(d)?.total ?? 0))
  return (
    <div className="bars" role="img" aria-label="Свет за последние 14 дней">
      {days.map((d) => {
        const v = g.world.light.get(d)?.total ?? 0
        return (
          <span key={d} className="bar" title={`${d}: ${v} света`}>
            <span style={{ height: `${Math.max(v ? 6 : 2, (v / max) * 100)}%` }} className={v ? 'on' : ''} />
          </span>
        )
      })}
    </div>
  )
}

function weekSummary(g: Game) {
  const ws = weekStart(g.today)
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i)).filter((d) => d <= g.today)
  const active = days.filter((d) => g.world.light.get(d)?.active).length
  const light = days.reduce((s, d) => s + (g.world.light.get(d)?.total ?? 0), 0)
  const done = g.tasks.filter((t) => t.data.done && t.data.doneDate && t.data.doneDate >= ws).length
  let marks = 0
  let planned = 0
  for (const st of g.world.habits.values())
    for (const d of days) {
      const s = st.days.get(d)
      if (s === 'full' || s === 'min') marks++
      if (s && s !== 'off' && s !== 'rest') planned++
    }
  return { active, light, done, marks, planned, days: days.length }
}

/** «Что мне помогает»: вывод только при 10 и более записях и с указанием, на чём он основан. */
function Insights({ g }: { g: Game }) {
  const active = g.world.activeDays
  const items: string[] = []
  if (active.length >= 10) {
    const byWd = Array.from({ length: 7 }, () => 0)
    for (const d of active) byWd[weekday(d)]! += 1
    const best = byWd.indexOf(Math.max(...byWd))
    items.push(`Самый частый активный день — ${WD[best]}: ${byWd[best]} из ${active.length} активных дней.`)
    const mins = [...g.world.habits.values()].reduce((s, st) => s + [...st.days.values()].filter((x) => x === 'min').length, 0)
    if (mins >= 5) items.push(`Минимум выручил ${mins} раз — в эти дни ритм не прервался.`)
  }
  const focusMin = g.focus.reduce((s, f) => s + f.data.minutes, 0)
  if (g.focus.length >= 10) items.push(`Фокус: ${g.focus.length} сессий, ${focusMin} минут.`)
  for (const s of g.shadows) {
    const info = shadowInfo(g, s)
    if (info.records >= 10 && info.topSignals.feeling[0]) items.push(`«${s.data.name}»: чаще всего тянет, когда ${info.topSignals.feeling[0][0].toLowerCase()} (${info.topSignals.feeling[0][1]} из ${info.records} записей).`)
  }
  return items.length ? <ul className="plain">{items.map((t) => <li key={t}>{t}</li>)}</ul> : <Empty>Вывод появится, когда наберётся хотя бы 10 записей. Сейчас активных дней: {active.length}.</Empty>
}

export function Journal({ g }: { g: Game }) {
  const lvl = g.world.level
  const unlocked = diaryUnlocked(g)
  const week = g.weeks.find((w) => w.id === weekId(isoWeek(g.today)))
  const sum = weekSummary(g)
  const weeksUsing = Math.floor(diffDays(g.today, g.settings.created) / 7)
  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Журнал</h1>
      </header>

      <section className="card">
        <h2>Маяк · уровень {lvl.level}</h2>
        <Meter value={lvl.into / lvl.need} label={`До следующего уровня ${lvl.into} из ${lvl.need} света`} />
        <p className="stats">{lvl.into} из {lvl.need} света до уровня {lvl.level + 1} · всего {g.world.total} · активных дней {g.world.activeDays.length}</p>
        <LightBars g={g} />
        <p className="hint">Свет показывает вложенный труд и никогда не сгорает. Новые уровни добавляют острову дом, причал, мельницу и другое.</p>
      </section>

      <SeasonCard g={g} />

      <section className="card">
        <h2>Летопись недели</h2>
        <p className="stats">Активных дней {sum.active} из {sum.days} · привычек отмечено {sum.marks} из {sum.planned} · дел сделано {sum.done} · света {sum.light}</p>
        {week ? (
          <>
            {week.data.helped && <p><strong>Помогло:</strong> {week.data.helped}</p>}
            {week.data.change && <p><strong>Меняем:</strong> {week.data.change}</p>}
            {week.data.next && <p><strong>Шаги:</strong> {week.data.next}</p>}
            <button className="btn small" onClick={() => nav.open({ kind: 'week' })}>Изменить</button>
          </>
        ) : (
          <button className={`btn${weekday(g.today) >= 4 ? ' primary' : ''}`} onClick={() => nav.open({ kind: 'week' })}>Написать Летопись · 10 минут</button>
        )}
      </section>

      <section className="card">
        <h2>Дневник смотрителя</h2>
        <p className="hint">Страницы открываются с уровнями маяка и пройденными главами целей. Открыто {unlocked} из {DIARY.length}.</p>
        <div className="diary-list">
          {DIARY.map((p, i) => (
            <button key={p.title} className={`diary-item${i < unlocked ? '' : ' locked'}`} disabled={i >= unlocked} onClick={() => nav.open({ kind: 'diary', n: i })}>
              <span>{i + 1}</span> {i < unlocked ? p.title : 'Страница в тумане'}
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Находки</h2>
        {g.world.finds.length ? (
          <div className="finds">
            {g.world.finds.slice().reverse().map((f, i) => {
              const [emoji, name] = FINDS[f.index] ?? FINDS[0]
              return <span key={`${f.date}-${i}`} className="find" title={f.date}><span aria-hidden="true">{emoji}</span> {name}</span>
            })}
          </div>
        ) : (
          <Empty>Прилив иногда приносит находки в дни, когда вы что-то сделали.</Empty>
        )}
      </section>

      <HeadTrend g={g} />

      <section className="card">
        <h2>Что мне помогает</h2>
        <Insights g={g} />
      </section>

      {weeksUsing >= 4 && (
        <section className="card">
          <h2>Проверка через 4 недели</h2>
          <ul className="plain">{CHECK_QUESTIONS.map((q) => <li key={q}>{q}</li>)}</ul>
          <p className="hint">Если на два вопроса из четырёх ответ «нет», меняем механику, а не ругаем себя. Пройдено глав: {chaptersDone(g)}.</p>
        </section>
      )}

      {g.weeks.length > 1 && (
        <section className="card">
          <h2>Прошлые недели</h2>
          {g.weeks.slice(0, -1).reverse().slice(0, 8).map((w) => (
            <p key={w.id} className="item-sub">{w.data.date}: {w.data.helped || '—'}{w.data.change ? ` · меняем: ${w.data.change}` : ''}</p>
          ))}
        </section>
      )}
    </div>
  )
}

function SeasonCard({ g }: { g: Game }) {
  const s = season(g)
  const start = nextFreshStart(g.today)
  return (
    <section className="card">
      <h2>{s.name}</h2>
      <p className="if-then">{s.line}</p>
      <Meter value={(s.week - 1) / SEASON_WEEKS} label={`Неделя ${s.week} из ${SEASON_WEEKS}`} />
      <p className="stats">Неделя {s.week} из {SEASON_WEEKS} · сезон {s.n + 1}{s.pending ? ` · новый сезон начнётся ${s.pending}` : ''}</p>
      {!s.pending && s.week >= SEASON_WEEKS && (
        <button className="btn" onClick={() => Act.newSeason(g, start)}>Начать новый сезон {start === g.today ? 'сегодня' : 'с понедельника'}</button>
      )}
      <p className="hint">Сезон — это новая погода и палитра острова. Свет, уровни и деревья остаются.</p>
    </section>
  )
}

/** Вечерняя оценка «голова свободна»: эта неделя против прошлой. */
function HeadTrend({ g }: { g: Game }) {
  const avg = (from: number, to: number) => {
    const v = Array.from({ length: to - from }, (_, i) => g.days.get(addDays(g.today, -(from + i)))?.headFree).filter((x): x is number => !!x)
    return v.length ? { mean: v.reduce((a, b) => a + b, 0) / v.length, n: v.length } : null
  }
  const now = avg(0, 7)
  const before = avg(7, 14)
  if (!now) return null
  return (
    <section className="card">
      <h2>Голова свободна</h2>
      <p className="stats">
        Среднее за 7 дней: {now.mean.toFixed(1)} из 5 ({now.n} вечеров){before ? ` · неделей раньше: ${before.mean.toFixed(1)}` : ''}
      </p>
    </section>
  )
}

export function WeekSheet({ g }: { g: Game }) {
  const existing = g.weeks.find((w) => w.id === weekId(isoWeek(g.today)))
  const [helped, setHelped] = useState(existing?.data.helped ?? '')
  const [change, setChange] = useState(existing?.data.change ?? '')
  const [next, setNext] = useState(existing?.data.next ?? '')
  const sum = weekSummary(g)
  const drifted = hold(g).drifted
  return (
    <Sheet title="Летопись недели">
      {drifted.length > 0 && (
        <div className="note">
          <p>{SHELLS.drifted}: ракушки, до которых не дошли руки. «Когда-нибудь» и «По случаю» останутся на месте.</p>
          <button className="btn small" onClick={async () => { await Act.releaseDrifted(g); nav.toast(SHELLS.released) }}>{SHELLS.releaseAll}</button>
        </div>
      )}
      <p className="stats">Активных дней {sum.active} из {sum.days} · привычек {sum.marks} из {sum.planned} · дел {sum.done} · света {sum.light}</p>
      <Field label={WEEK_QUESTIONS.helped} value={helped} onChange={setHelped} multiline placeholder="Делал растяжку сразу после кофе" />
      <Field label={WEEK_QUESTIONS.change} value={change} onChange={setChange} multiline placeholder="Чтение перенести на утро" hint="Одно правило. Больше — уже план на месяц." />
      <Field label={WEEK_QUESTIONS.next} value={next} onChange={setNext} multiline placeholder="Закончить главу про испанский" />
      <button className="btn primary block" onClick={async () => {
        await Act.saveWeek(g, { helped: helped.trim() || undefined, change: change.trim() || undefined, next: next.trim() || undefined } as Omit<WeekData, 'date'>)
        if (!existing) chime()
        nav.close()
        nav.toast(existing ? 'Летопись обновлена.' : 'Неделя записана в Летопись. +20 света.')
      }}>Записать</button>
    </Sheet>
  )
}

export function DiarySheet({ n }: { n: number }) {
  const p = DIARY[n]
  if (!p) return null
  return (
    <Sheet title={p.title}>
      <p className="diary-text">{p.text}</p>
      <div className="row">
        {n > 0 && <button className="btn ghost" onClick={() => nav.open({ kind: 'diary', n: n - 1 })}>Назад</button>}
        <button className="btn grow" onClick={nav.close}>Закрыть</button>
      </div>
    </Sheet>
  )
}
