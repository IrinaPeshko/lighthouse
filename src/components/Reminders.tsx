import { useEffect, useState } from 'react'
import { IGNORED_ASK, type RemindSettings } from '../../shared/domain/reminders'
import { Act, type Game } from '../model'
import { currentSubscription, pushSupport, resetKind, sendTestPush, subscribe, unsubscribe, usePushStatus } from '../push'
import { useSync } from '../sync/sync'

const KIND_LABEL: Record<string, string> = { habit: 'привычки', main: 'главного дела', evening: 'вечернего свитка' }

function setRemind(g: Game, part: Partial<RemindSettings>) {
  return Act.setSettings({ remind: { ...(g.settings.remind ?? {}), ...part }, tz: Intl.DateTimeFormat().resolvedOptions().timeZone })
}

/** Не больше трёх напоминаний в день, по умолчанию выключены, тексты без подробностей. */
export function Reminders({ g }: { g: Game }) {
  const sync = useSync()
  const support = pushSupport()
  const [subscribed, setSubscribed] = useState<boolean | null>(null)
  const [msg, setMsg] = useState('')
  const [status, refresh] = usePushStatus(!!sync.email)
  const r = g.settings.remind ?? {}

  useEffect(() => {
    void currentSubscription().then((s) => setSubscribed(!!s)).catch(() => setSubscribed(false))
  }, [])

  if (!sync.email) return <p className="hint">Напоминания отправляет сервер, поэтому сначала нужен вход (раздел выше).</p>
  if (support === 'install') return <p className="hint">На iPhone напоминания работают только у установленного приложения (iOS 16.4 и новее): Safari → «Поделиться» → «На экран „Домой“», затем откройте Маяк по иконке и включите напоминания здесь.</p>
  if (support === 'no') return <p className="hint">Этот браузер не умеет получать напоминания.</p>

  const ignored = status?.state.filter((s) => s.ignored >= IGNORED_ASK && !s.paused) ?? []
  const paused = status?.state.filter((s) => s.paused) ?? []

  return (
    <>
      {!subscribed ? (
        <>
          <p className="hint">По умолчанию выключены. Не больше трёх в день, без подробностей на заблокированном экране и без упрёков.</p>
          <button className="btn block" onClick={async () => {
            const res = await subscribe().catch(() => 'error' as const)
            setMsg({ ok: 'Напоминания включены на этом устройстве.', denied: 'Разрешение не дано. Его можно включить в настройках браузера или телефона.', nokey: 'На сервере ещё не настроены ключи напоминаний.', error: 'Не получилось. Проверьте сеть.' }[res])
            if (res === 'ok') {
              setSubscribed(true)
              if (!g.settings.remind) await setRemind(g, { evening: '21:30', main: true })
              refresh()
            }
          }}>Включить напоминания на этом устройстве</button>
        </>
      ) : (
        <>
          <label className="check-row">
            <input type="checkbox" checked={!!r.habit} onChange={(e) => setRemind(g, { habit: e.target.checked ? '09:00' : null })} />
            Привычки
            {r.habit && <input type="time" className="inline-time" value={r.habit} onChange={(e) => setRemind(g, { habit: e.target.value || null })} aria-label="Время напоминания о привычках" />}
          </label>
          <label className="check-row">
            <input type="checkbox" checked={!!r.main} onChange={(e) => setRemind(g, { main: e.target.checked })} />
            Главное дело — во время, назначенное утром
          </label>
          <label className="check-row">
            <input type="checkbox" checked={!!r.evening} onChange={(e) => setRemind(g, { evening: e.target.checked ? '21:30' : null })} />
            Вечерний свиток
            {r.evening && <input type="time" className="inline-time" value={r.evening} onChange={(e) => setRemind(g, { evening: e.target.value || null })} aria-label="Время вечернего свитка" />}
          </label>
          <p className="hint">Если дело уже сделано, напоминание не придёт. Часовой пояс: {g.settings.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone}.</p>
          {ignored.map((s) => (
            <div className="note" key={s.kind}>
              <p>Напоминания {KIND_LABEL[s.kind]} несколько дней не открываются. Сменить время или выключить?</p>
              <div className="row wrap">
                <button className="btn small" onClick={async () => { await resetKind(s.kind); refresh() }}>Оставить как есть</button>
                <button className="btn small ghost" onClick={async () => { await setRemind(g, s.kind === 'main' ? { main: false } : { [s.kind]: null }); await resetKind(s.kind); refresh() }}>Выключить</button>
              </div>
            </div>
          ))}
          {paused.map((s) => (
            <div className="note" key={s.kind}>
              <p>Напоминания {KIND_LABEL[s.kind]} молчат после недели без ответа.</p>
              <button className="btn small" onClick={async () => { await resetKind(s.kind); refresh() }}>Включить снова</button>
            </div>
          ))}
          <div className="row wrap">
            <button className="btn small" onClick={async () => { const res = await sendTestPush(); const n = res.ok ? ((await res.json()) as { sent: number }).sent : 0; setMsg(n > 0 ? `Пробное отправлено, устройств: ${n}.` : 'Не получилось отправить. Попробуйте включить напоминания заново.') }}>Прислать пробное</button>
            <button className="btn small ghost" onClick={async () => { await unsubscribe(); setSubscribed(false); setMsg('На этом устройстве напоминания выключены.') }}>Выключить на этом устройстве</button>
          </div>
        </>
      )}
      {msg && <p className="hint" role="status">{msg}</p>}
    </>
  )
}
