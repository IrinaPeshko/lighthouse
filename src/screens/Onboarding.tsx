import { useState } from 'react'
import { Field } from '../components/ui'
import { chime } from '../feedback'
import { Act, type Game } from '../model'
import { Scene } from '../scene/Scene'
import { Account, Backup } from './Settings'

type Path = 'new' | 'stop' | 'clear'

/** Первый вход: без регистрации и анкет, до первого действия не больше трёх минут. */
export function Onboarding({ g }: { g: Game }) {
  const [path, setPath] = useState<Path | 'import' | 'login'>()
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [thoughts, setThoughts] = useState(['', '', '', '', ''])
  const [stage, setStage] = useState<'ask' | 'act'>('ask')
  const finish = () => Act.setSettings({ onboarded: true })

  const save = async () => {
    if (path === 'new' || path === 'stop' || path === 'clear') await Act.setSettings({ firstPath: path })
    if (path === 'new') {
      const id = await Act.saveHabit({ name: b.trim(), anchor: a.trim(), mini: b.trim(), created: g.today, schedule: [{ from: g.today, days: [0, 1, 2, 3, 4, 5, 6] }] })
      void id
    } else if (path === 'stop') {
      await Act.saveShadow({ name: a.trim(), created: g.today })
    } else if (path === 'clear') {
      for (const t of thoughts) if (t.trim()) await Act.addThought(t)
    }
    setStage('act')
  }

  if (stage === 'act') {
    const habit = g.activeHabits[0]
    return (
      <div className="onboarding">
        <Scene hour={new Date().getHours()} beam={0.2} lit={false} level={1} trees={habit ? [0] : []} fog={path === 'stop' ? 0.6 : 0} islands={[]} finds={0} compact />
        <h1>Две минуты прямо сейчас</h1>
        {path === 'new' && habit && <p>Сделайте минимум: <strong>{habit.data.mini}</strong>. Потом нажмите кнопку — и зажжётся первый огонь.</p>}
        {path === 'stop' && <p>Неделю просто наблюдаем. Когда потянет — нажмите «Тянет» во вкладке «Тени»: три касания. А сейчас сделайте одно маленькое полезное дело — например, выпейте стакан воды.</p>}
        {path === 'clear' && <p>Мысли в Трюме, голова легче. Выберите одну и сделайте первое движение — или просто отметьте, что выгрузка сделана.</p>}
        <button className="btn primary block big" onClick={async () => {
          if (path === 'new' && habit) await Act.setMark(habit.id, g.today, 'min')
          else await Act.addTask({ title: path === 'stop' ? 'Одно маленькое полезное дело' : 'Выгрузить голову в Трюм', date: g.today, done: true, doneDate: g.today })
          chime()
          await finish()
        }}>Сделал — зажечь огонь</button>
        <button className="btn ghost block" onClick={finish}>Позже</button>
      </div>
    )
  }

  return (
    <div className="onboarding">
      <Scene hour={new Date().getHours()} beam={0} lit={false} level={1} trees={[]} fog={0.3} islands={[]} finds={0} compact />
      <p className="fox"><span className="fox-name">Фонарь:</span> Здравствуйте. Я зажгу маленький огонь, а остров будет расти от ваших настоящих дел.</p>
      {!path && (
        <>
          <h1>Что сейчас важнее?</h1>
          <div className="stack">
            <button className="btn block big left" onClick={() => setPath('new')}>Начать новое<small>Одна полезная привычка</small></button>
            <button className="btn block big left" onClick={() => setPath('stop')}>Перестать делать старое<small>Одна привычка, от которой хочется уйти</small></button>
            <button className="btn block big left" onClick={() => setPath('clear')}>Разгрузить голову<small>Пять мыслей в Трюм</small></button>
          </div>
          <button className="quiet-link" onClick={() => setPath('login')}>У меня уже есть остров на другом устройстве</button>
          <button className="quiet-link" onClick={() => setPath('import')}>У меня есть копия прогресса из прежней игры</button>
        </>
      )}
      {path === 'new' && (
        <>
          <h1>Одна привычка</h1>
          <Field label="Если… (якорь)" value={a} onChange={setA} placeholder="После утреннего кофе" autoFocus hint="Событие, после которого вы это делаете." />
          <Field label="…то минимум" value={b} onChange={setB} placeholder="1 минута растяжки" hint="Настолько маленький, чтобы получался даже в худший день." />
        </>
      )}
      {path === 'stop' && (
        <>
          <h1>Одна Тень</h1>
          <Field label="От какой привычки хочется уйти?" value={a} onChange={setA} placeholder="Листать ленту перед сном" autoFocus hint="Первую неделю ничего не запрещаем — только замечаем." />
        </>
      )}
      {path === 'clear' && (
        <>
          <h1>Что крутится в голове?</h1>
          {thoughts.map((t, i) => (
            <Field key={i} label={`Мысль ${i + 1}`} value={t} onChange={(v) => setThoughts(thoughts.map((x, j) => (j === i ? v : x)))} autoFocus={i === 0} />
          ))}
        </>
      )}
      {path === 'import' && (
        <>
          <h1>Перенос прогресса</h1>
          <p className="hint">В прежней игре: Настройки → Резервная копия → «Скопировать». Здесь — вставьте текст или загрузите файл.</p>
          <Backup onDone={() => void finish()} />
        </>
      )}
      {path === 'login' && (
        <>
          <h1>Вход</h1>
          <Account />
          <p className="hint">После входа остров загрузится сам.</p>
        </>
      )}
      {path && path !== 'import' && path !== 'login' && (
        <button className="btn primary block" disabled={path === 'clear' ? !thoughts.some((t) => t.trim()) : path === 'new' ? !a.trim() || !b.trim() : !a.trim()} onClick={save}>Дальше</button>
      )}
      {path && <button className="btn ghost block" onClick={() => setPath(undefined)}>Назад</button>}
    </div>
  )
}
