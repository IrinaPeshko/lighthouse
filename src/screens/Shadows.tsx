import { useEffect, useRef, useState } from 'react'
import { BALANCE } from '../../shared/domain/balance'
import { isRiskySubstance } from '../../shared/domain/shadow'
import type { Rec, ShadowData, UrgeData } from '../../shared/domain/types'
import { Chips, Empty, Field, Icon, Meter, Sheet } from '../components/ui'
import { Store } from '../db/store'
import { chime } from '../feedback'
import { Act, shadowInfo, type Game } from '../model'
import { nav } from '../nav'
import { SeaToggle } from '../components/SeaToggle'
import { BARRIERS, URGE_CHIPS } from '../texts/ru'

function Doctor() {
  return (
    <div className="note warn">
      <p><strong>Сначала — врач.</strong> При зависимости от алкоголя, снотворных, успокоительных или опиоидов резко бросать бывает опасно для здоровья. Обсудите план с врачом; Маяк может помогать рядом, но не вместо него.</p>
    </div>
  )
}

export function Shadows({ g }: { g: Game }) {
  const active = g.shadows.filter((s) => !s.data.released)
  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Тени</h1>
        {active.length === 0 && <button className="btn" onClick={() => nav.open({ kind: 'shadow' })}><Icon name="plus" size={18} /> Назвать Тень</button>}
      </header>
      <p className="lead">Тень — привычка, от которой хочется уйти. Она бледнеет, когда вы замечаете тягу и пережидаете её. Срыв — запись о сигнале, а не обнуление.</p>
      {!g.settings.shadowSync && <p className="hint privacy">Записи о Тенях хранятся только на этом устройстве.</p>}
      {active.length === 0 && <Empty>Теней нет. Если захотите поработать с одной привычкой, начнём с недели разведки — без запретов.</Empty>}
      {active.map((s) => <ShadowCard key={s.id} g={g} s={s} />)}
      {active.length > 0 && <p className="hint">В работе одна Тень за раз: так на неё хватает внимания.</p>}
    </div>
  )
}

function ShadowCard({ g, s }: { g: Game; s: Rec<ShadowData> }) {
  const info = shadowInfo(g, s)
  const scout = info.phase === 'scout'
  return (
    <article className="card shadow-card">
      <h2>{s.data.name}</h2>
      {s.data.risky && <Doctor />}
      {info.clarity !== null ? (
        <>
          <Meter value={info.clarity} label={`Пережито ${Math.round(info.clarity * 100)}% волн за 14 дней`} />
          <p className="stats">Пережито {Math.round(info.clarity * 100)}% волн за 14 дней · записей {info.records}</p>
        </>
      ) : (
        <p className="stats">Шкала появится после {BALANCE.shadow.minRecords} записей. Сейчас: {info.records}.</p>
      )}

      {scout ? (
        <>
          <p><strong>Разведка.</strong> Ничего менять не нужно. Когда тянет — три касания: где, что чувствую, что было перед этим. {info.scoutDaysLeft > 0 ? `Осталось дней: ${info.scoutDaysLeft}.` : 'Неделя прошла — можно собрать план.'}</p>
          <div className="row wrap">
            <button className="btn primary big" onClick={() => nav.open({ kind: 'urge', shadowId: s.id })}>Тянет</button>
            <button className={`btn${info.scoutDaysLeft === 0 ? ' primary' : ''}`} onClick={() => nav.open({ kind: 'shadow', id: s.id, plan: true })}>Собрать план{info.scoutDaysLeft > 0 ? ' раньше' : ''}</button>
          </div>
        </>
      ) : (
        <>
          <p className="if-then">Если <em>{s.data.subIf?.toLowerCase()}</em>, то <em>{s.data.subThen?.toLowerCase()}</em></p>
          {s.data.barrier && <p className="hint">Преграда: {s.data.barrier}</p>}
          <div className="row wrap">
            <button className="btn primary big" onClick={() => nav.overlay({ kind: 'wave', shadowId: s.id })}>Накрыло</button>
            <button className="btn" onClick={() => nav.open({ kind: 'urge', shadowId: s.id })}>Записать тягу</button>
            <button className="btn ghost" onClick={() => nav.open({ kind: 'slip', shadowId: s.id })}>Сорвался</button>
          </div>
        </>
      )}

      {info.topSignals.place.length > 0 && (
        <details>
          <summary>Мои сигналы</summary>
          <p>Где: {info.topSignals.place.map(([k, n]) => `${k} (${n})`).join(', ') || '—'}</p>
          <p>Чувство: {info.topSignals.feeling.map(([k, n]) => `${k} (${n})`).join(', ') || '—'}</p>
          <p>Перед этим: {info.topSignals.before.map(([k, n]) => `${k} (${n})`).join(', ') || '—'}</p>
          {info.daysSinceSlip !== null && <p className="hint">Дней с последнего срыва: {info.daysSinceSlip}. Этот счётчик ничего не обнуляет.</p>}
        </details>
      )}
      <div className="row wrap actions">
        {!scout && <button className="btn small" onClick={() => nav.open({ kind: 'shadow', id: s.id, plan: true })}>Изменить план</button>}
        <button className="btn small ghost" onClick={() => Act.saveShadow({ ...s.data, released: g.today }, s.id)}>Закончить работу с Тенью</button>
      </div>
    </article>
  )
}

export function ShadowSheet({ g, id, plan }: { g: Game; id?: string; plan?: boolean }) {
  const s = id ? g.shadows.find((x) => x.id === id) : undefined
  const [name, setName] = useState(s?.data.name ?? '')
  const [why, setWhy] = useState(s?.data.why ?? '')
  const [subIf, setSubIf] = useState(s?.data.subIf ?? '')
  const [subThen, setSubThen] = useState(s?.data.subThen ?? '')
  const [barrier, setBarrier] = useState(s?.data.barrier ?? '')
  const [target, setTarget] = useState<'reduce' | 'quit'>(s?.data.target ?? 'reduce')
  const [limit, setLimit] = useState(s?.data.limit ?? '')
  const risky = isRiskySubstance(name)
  const info = s ? shadowInfo(g, s) : undefined

  if (!plan) {
    return (
      <Sheet title="Новая Тень">
        <Field label="От какой привычки хочется уйти?" value={name} onChange={setName} placeholder="Листать ленту перед сном" autoFocus />
        {risky && <Doctor />}
        <Field label="Зачем мне это" value={why} onChange={setWhy} placeholder="Высыпаться и меньше тревожиться" hint="Покажем, когда накроет." />
        <p className="hint">Первые 7 дней — разведка: просто отмечаете тягу, ничего не запрещая.</p>
        <button className="btn primary block" disabled={!name.trim()} onClick={async () => {
          await Act.saveShadow({ name: name.trim(), why: why.trim() || undefined, created: g.today, risky })
          nav.close()
        }}>Начать разведку</button>
      </Sheet>
    )
  }
  const sig = info?.topSignals
  return (
    <Sheet title={`План: ${s?.data.name ?? ''}`}>
      {sig && sig.place.length > 0 && (
        <p className="note">Чаще всего: {[sig.place[0]?.[0], sig.feeling[0]?.[0], sig.before[0]?.[0]].filter(Boolean).join(' · ')}</p>
      )}
      <p className="label">1. Замена — другое действие на тот же сигнал</p>
      <Field label="Если…" value={subIf} onChange={setSubIf} placeholder="Потянулся к телефону в очереди" />
      <Field label="…то я" value={subThen} onChange={setSubThen} placeholder="Сделаю 5 медленных вдохов" />
      <p className="label">2. Преграда — сделать заранее</p>
      <div className="chips">{BARRIERS.map((b) => <button key={b} className={`chip${barrier === b ? ' on' : ''}`} onClick={() => setBarrier(b)}>{b}</button>)}</div>
      <Field label="Или своя" value={barrier} onChange={setBarrier} />
      <p className="label">3. Цель</p>
      <Chips label="Цель" options={[{ v: 'reduce', label: 'Сократить' }, { v: 'quit', label: 'Отказаться' }]} value={target} onChange={setTarget} />
      {target === 'reduce' && <Field label="До какого предела" value={limit} onChange={setLimit} placeholder="Не больше 20 минут в день" />}
      <Field label="Зачем мне это" value={why} onChange={setWhy} />
      <button className="btn primary block" disabled={!subIf.trim() || !subThen.trim() || !s} onClick={async () => {
        if (!s) return
        await Act.saveShadow({ ...s.data, subIf: subIf.trim(), subThen: subThen.trim(), barrier: barrier.trim() || undefined, target, limit: limit.trim() || undefined, why: why.trim() || undefined, planDate: s.data.planDate ?? g.today }, s.id)
        nav.close()
        nav.toast(barrier ? `Сделайте преграду сейчас: ${barrier.toLowerCase()}.` : 'План готов.')
      }}>Сохранить план</button>
      {(!subIf.trim() || !subThen.trim()) && <p className="hint">Без плана «если — то» Тень не сохраняется: он и есть главный инструмент.</p>}
    </Sheet>
  )
}

export function UrgeSheet({ g, shadowId }: { g: Game; shadowId: string }) {
  const [place, setPlace] = useState<string>()
  const [feeling, setFeeling] = useState<string>()
  const [before, setBefore] = useState<string>()
  const scout = !g.shadows.find((s) => s.id === shadowId)?.data.planDate
  const opts = (list: string[]) => list.map((v) => ({ v, label: v }))
  const save = async (outcome?: UrgeData['outcome']) => {
    await Act.logUrge({ shadowId, place, feeling, before, outcome })
    nav.close()
    nav.toast(outcome === 'passed' ? 'Волна прошла. Это навык, и он растёт.' : 'Записали. Это уже наблюдение, а наблюдение помогает.')
  }
  return (
    <Sheet title="Тянет">
      <p className="label">Где я?</p>
      <Chips label="Где" options={opts(URGE_CHIPS.place)} value={place} onChange={setPlace} />
      <p className="label">Что чувствую?</p>
      <Chips label="Чувство" options={opts(URGE_CHIPS.feeling)} value={feeling} onChange={setFeeling} />
      <p className="label">Что было перед этим?</p>
      <Chips label="Перед этим" options={opts(URGE_CHIPS.before)} value={before} onChange={setBefore} />
      {scout ? (
        <button className="btn primary block" onClick={() => save()}>Записать</button>
      ) : (
        <div className="row wrap">
          <button className="btn primary grow" onClick={() => save('passed')}>Переждал</button>
          <button className="btn" onClick={() => save()}>Пока не знаю</button>
          <button className="btn ghost" onClick={async () => { const id = await Act.logUrge({ shadowId, place, feeling, before, outcome: 'slipped' }); nav.open({ kind: 'slip', shadowId, urgeId: id }) }}>Сорвался</button>
        </div>
      )}
    </Sheet>
  )
}

export function SlipSheet({ g, shadowId, urgeId }: { g: Game; shadowId: string; urgeId?: string }) {
  const s = g.shadows.find((x) => x.id === shadowId)
  const [signal, setSignal] = useState('')
  const [change, setChange] = useState('')
  if (!s) return null
  return (
    <Sheet title="Записали">
      <p>Срыв — это не начало с нуля. Это информация о сигнале. Два вопроса — и план станет точнее.</p>
      <Field label="Что было сигналом?" value={signal} onChange={setSignal} placeholder="Устал после работы, лёг с телефоном" multiline autoFocus />
      <Field label="Что изменим?" value={change} onChange={setChange} placeholder="Заряжать телефон на кухне" multiline />
      <button className="btn primary block" onClick={async () => {
        if (urgeId) await Store.patch<UrgeData>(urgeId, { signal: signal.trim() || undefined, change: change.trim() || undefined })
        else await Act.logUrge({ shadowId, outcome: 'slipped', signal: signal.trim() || undefined, change: change.trim() || undefined })
        if (change.trim()) await Act.saveShadow({ ...s.data, barrier: [s.data.barrier, change.trim()].filter(Boolean).join('; ') }, s.id)
        nav.close()
        nav.toast('Спасибо за честность. План обновлён.')
      }}>Сохранить</button>
    </Sheet>
  )
}

/** «Накрыло»: 10 минут дыхания и моря. Выйти можно в любой момент. */
export function WaveOverlay({ g, shadowId }: { g: Game; shadowId: string }) {
  const s = g.shadows.find((x) => x.id === shadowId)
  const total = BALANCE.shadow.waveMinutes * 60
  const start = useRef(Date.now())
  const [left, setLeft] = useState(total)
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    const id = window.setInterval(() => {
      const l = Math.max(0, total - Math.floor((Date.now() - start.current) / 1000))
      setLeft(l)
      if (l === 0) setAsking(true)
    }, 500)
    return () => clearInterval(id)
  }, [total])
  const finish = async (outcome?: UrgeData['outcome']) => {
    await Act.logUrge({ shadowId, outcome, wave: true })
    nav.overlay(null)
    if (outcome === 'passed') {
      chime()
      nav.toast('Волна прошла. +10 света.')
    } else if (outcome === 'slipped') nav.open({ kind: 'slip', shadowId })
  }
  const mm = Math.floor(left / 60)
  const ss = String(left % 60).padStart(2, '0')
  return (
    <div className="overlay wave" role="dialog" aria-modal="true" aria-label="Волна">
      <div className="breath" aria-hidden="true"><span /></div>
      <SeaToggle />
      <p className="breath-hint">Вдох — пока круг растёт. Выдох — пока уменьшается.</p>
      <p className="timer" aria-live="off">{mm}:{ss}</p>
      {s?.data.subThen && <p className="wave-text">Ваша замена: {s.data.subThen}</p>}
      {s?.data.why && <p className="wave-text">Зачем: {s.data.why}</p>}
      <p className="wave-text soft">Тяга похожа на волну: поднимается, достигает пика и спадает. Можно просто смотреть.</p>
      {asking ? (
        <div className="row wrap center">
          <button className="btn primary" onClick={() => finish('passed')}>Волна прошла</button>
          <button className="btn" onClick={() => finish()}>Не уверен</button>
          <button className="btn ghost light" onClick={() => finish('slipped')}>Сорвался</button>
        </div>
      ) : (
        <button className="btn ghost light" onClick={() => setAsking(true)}>Выйти</button>
      )}
    </div>
  )
}
