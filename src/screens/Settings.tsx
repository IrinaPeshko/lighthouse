import { useRef, useState } from 'react'
import { Reminders } from '../components/Reminders'
import { Chips, Field, Sheet } from '../components/ui'
import { downloadBackup, exportBackup, importBackup } from '../db/backup'
import { Store } from '../db/store'
import { Act, type Game } from '../model'
import { nav } from '../nav'
import { Sync, useSync } from '../sync/sync'

export function Account() {
  const sync = useSync()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  if (sync.email) {
    const status = { off: 'выключена', idle: 'всё сохранено', syncing: 'сохраняю…', offline: 'нет сети — отправлю позже', error: 'не удалось, попробую снова' }[sync.status]
    return (
      <>
        <p>Вход выполнен: <strong>{sync.email}</strong></p>
        <p className="hint">Синхронизация: {status}{sync.last ? ` · ${new Date(sync.last).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : ''}</p>
        <div className="row wrap">
          <button className="btn" onClick={() => Sync.now()}>Синхронизировать</button>
          <button className="btn ghost" onClick={() => Sync.logout()}>Выйти</button>
        </div>
      </>
    )
  }
  return (
    <>
      <p className="hint">Маяк работает без входа. Вход нужен, чтобы остров был одинаковым на телефоне и компьютере. Код приходит письмом — его нужно ввести здесь, внутри приложения.</p>
      {sync.error && <p className="note">{sync.error}</p>}
      {!sent ? (
        <form onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          const ok = await Sync.requestCode(email.trim()).catch(() => false)
          setBusy(false)
          if (ok) { setSent(true); setMsg('Если адрес разрешён, письмо с кодом уже в пути. Код действует 10 минут.') }
          else setMsg('Сервер недоступен. Проверьте сеть.')
        }}>
          <Field label="Почта" type="email" inputMode="email" value={email} onChange={setEmail} placeholder="you@example.com" />
          <button className="btn primary block" disabled={!email.includes('@') || busy}>Получить код</button>
        </form>
      ) : (
        <form onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          const r = await Sync.verify(email.trim(), code).catch(() => 'error' as const)
          setBusy(false)
          setMsg(r === 'ok' ? 'Готово. Остров синхронизирован.' : r === 'wrong' ? 'Код не подошёл или устарел.' : 'Сервер недоступен.')
        }}>
          <Field label="Код из письма" inputMode="numeric" value={code} onChange={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} placeholder="123456" />
          <div className="row">
            <button type="button" className="btn ghost" onClick={() => { setSent(false); setCode('') }}>Другая почта</button>
            <button className="btn primary grow" disabled={code.length !== 6 || busy}>Войти</button>
          </div>
        </form>
      )}
      {msg && <p className="hint" role="status">{msg}</p>}
    </>
  )
}

export function Backup({ onDone }: { onDone?: () => void }) {
  const [text, setText] = useState('')
  const [msg, setMsg] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const run = async (t: string) => {
    try {
      const r = await importBackup(t)
      setMsg(`Перенесено записей: ${r.count}${r.legacy ? ' (из прежней версии игры)' : ''}. Совпадающие записи не удвоены.`)
      setText('')
      onDone?.()
    } catch (e) {
      setMsg(e instanceof Error && e.message.includes('Маяка') ? e.message : 'Не получилось прочитать копию. Проверьте, что вставлен весь текст.')
    }
  }
  return (
    <>
      <div className="row wrap">
        <button className="btn" onClick={downloadBackup}>Скачать файл</button>
        <button className="btn" onClick={async () => { await navigator.clipboard.writeText(exportBackup()); setMsg('Копия в буфере обмена.') }}>Скопировать</button>
        <button className="btn" onClick={() => file.current?.click()}>Загрузить файл</button>
        <input ref={file} type="file" accept="application/json,.json,.txt" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) await run(await f.text()) }} />
      </div>
      <Field label="Вставить копию" value={text} onChange={setText} multiline maxLength={2_000_000} placeholder="Вставьте сюда текст копии — новой или из прежней игры" />
      <button className="btn block" disabled={!text.trim()} onClick={() => run(text)}>Перенести</button>
      {msg && <p className="hint" role="status">{msg}</p>}
    </>
  )
}

export function SettingsSheet({ g }: { g: Game }) {
  const [confirm, setConfirm] = useState('')
  const hours = ['0', '2', '3', '4', '5', '6'].map((v) => ({ v, label: `${v}:00` }))
  return (
    <Sheet title="Настройки" wide>
      <h3 className="list-title">Вход и синхронизация</h3>
      <Account />

      <h3 className="list-title">Напоминания</h3>
      <Reminders g={g} />

      <h3 className="list-title">День</h3>
      <p className="label">Новый день начинается в</p>
      <Chips label="Начало дня" options={hours} value={String(g.settings.dayStartHour)} onChange={(v) => Act.setSettings({ dayStartHour: Number(v) })} />
      <p className="hint">Дела после полуночи относятся к прошедшему дню, пока не наступит это время.</p>

      <h3 className="list-title">Ракушки</h3>
      <label className="check-row">
        <input type="checkbox" checked={g.settings.shells !== false} onChange={(e) => Act.setSettings({ shells: e.target.checked })} />
        Мелкие дела-ракушки на экране «Сегодня»
      </label>
      <p className="hint">Мелочи вроде «помыть голову» или «написать другу»: видны три дня, потом тихо уходят в Трюм. Если выключить, записи останутся в Трюме, ничего не удалится.</p>

      <h3 className="list-title">Звук и вибрация</h3>
      <label className="check-row">
        <input type="checkbox" checked={g.settings.sound} onChange={(e) => Act.setSettings({ sound: e.target.checked })} />
        Тихий колокол и короткий отклик при отметке
      </label>

      <h3 className="list-title">Тени и приватность</h3>
      <label className="check-row">
        <input type="checkbox" checked={g.settings.shadowSync} onChange={(e) => Act.setSettings({ shadowSync: e.target.checked })} />
        Синхронизировать Тени между устройствами
      </label>
      <p className="hint">По умолчанию записи о вредных привычках и чувствах не покидают это устройство. Они никогда не попадают в уведомления и аналитику.</p>

      <h3 className="list-title">Резервная копия</h3>
      <Backup />

      <h3 className="list-title">Нужна помощь человека</h3>
      <p>Маяк не лечит депрессию, тревогу, СДВГ и зависимости. Если тяжело долго или становится хуже — обратитесь к врачу или психотерапевту. При угрозе жизни звоните 112.</p>

      <h3 className="list-title">Удалить всё</h3>
      <p className="hint">Удалит все записи на этом устройстве{g ? ' и на сервере, если выполнен вход' : ''}. Отменить нельзя — сначала скачайте копию.</p>
      <Field label="Напишите «удалить», чтобы подтвердить" value={confirm} onChange={setConfirm} />
      <button className="btn ghost block" disabled={confirm.trim().toLowerCase() !== 'удалить'} onClick={async () => {
        await Sync.wipeServer()
        await Sync.logout()
        await Store.wipe()
        location.reload()
      }}>Удалить всё</button>
      <p className="hint version">Маяк {__APP_VERSION__}</p>
    </Sheet>
  )
}

export function openSettings() {
  nav.open({ kind: 'settings' })
}
