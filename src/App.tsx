import { useEffect } from 'react'
import { DaySheetsHost } from './components/SheetsHost'
import { InstallHint } from './components/InstallHint'
import { Icon } from './components/ui'
import { FocusOverlay } from './components/Focus'
import { Locked } from './components/Locked'
import { Act, unlocked, useGame } from './model'
import { nav, useNav, type Tab } from './nav'
import { CalendarScreen } from './screens/CalendarScreen'
import { Garden } from './screens/Garden'
import { Journal } from './screens/Journal'
import { MapScreen } from './screens/MapScreen'
import { Onboarding } from './screens/Onboarding'
import { Shadows, WaveOverlay } from './screens/Shadows'
import { Today } from './screens/Today'
import { useSync } from './sync/sync'

const TABS: { id: Tab; label: string; icon: string; desktop?: boolean }[] = [
  { id: 'today', label: 'Сегодня', icon: 'today' },
  { id: 'calendar', label: 'Календарь', icon: 'calendar', desktop: true },
  { id: 'map', label: 'Карта', icon: 'map' },
  { id: 'garden', label: 'Сад', icon: 'garden' },
  { id: 'shadows', label: 'Тени', icon: 'shadows' },
  { id: 'journal', label: 'Журнал', icon: 'journal' },
]

const DATE_FMT = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })

export function App({ update }: { update: (() => void) | null }) {
  const g = useGame()
  const { tab, sheet, overlay, toast } = useNav()
  const sync = useSync()

  useEffect(() => {
    void Act.ensureSettings(g.today)
  }, [g.today])

  // На компьютере N открывает быстрый ввод в Трюм.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'n' || e.key === 'N' || e.key === 'т' || e.key === 'Т') {
        e.preventDefault()
        nav.open({ kind: 'inbox' })
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  if (!g.settings.onboarded) return <Onboarding g={g} />

  const [y, m, d] = g.today.split('-').map(Number)
  const dateLabel = DATE_FMT.format(new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1))

  return (
    <div className="app">
      <nav className="tabs" aria-label="Разделы">
        <div className="brand" aria-hidden="true">
          <Icon name="flame" size={20} /> Маяк
        </div>
        {TABS.map((t) => (
          <button key={t.id} className={`tab${tab === t.id ? ' on' : ''}${t.desktop ? ' desktop-only' : ''}${(t.id === 'map' || t.id === 'shadows' || t.id === 'journal') && !unlocked(g, t.id) ? ' soon' : ''}`} aria-current={tab === t.id ? 'page' : undefined} onClick={() => nav.tab(t.id)}>
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </button>
        ))}
        <button className="tab capture-side" onClick={() => nav.open({ kind: 'inbox' })}>
          <Icon name="plus" />
          <span>Трюм <kbd>N</kbd></span>
        </button>
      </nav>

      <main className="main">
        <header className="top">
          <div>
            <p className="date">{dateLabel}</p>
            <p className="level">Уровень {g.world.level.level} · {g.world.level.into}/{g.world.level.need} света</p>
          </div>
          <div className="top-actions">
            {sync.email && <span className={`sync-dot ${sync.status}`} title={`Синхронизация: ${sync.status}`} aria-label={`Синхронизация: ${sync.status === 'idle' ? 'всё сохранено' : sync.status}`} />}
            <button className={`icon-btn mobile-only${tab === 'calendar' ? ' active' : ''}`} onClick={() => nav.calendar()} aria-label="Календарь"><Icon name="calendar" /></button>
            <button className="icon-btn" onClick={() => nav.open({ kind: 'settings' })} aria-label="Настройки"><Icon name="gear" /></button>
          </div>
        </header>
        {tab === 'today' && <InstallHint />}
        {update && (
          <div className="install" role="status">
            <span>Есть новая версия Маяка.</span>
            <button className="btn small primary" onClick={update}>Обновить</button>
          </div>
        )}
        {tab === 'today' && <Today g={g} />}
        {tab === 'calendar' && <CalendarScreen g={g} />}
        {tab === 'map' && (unlocked(g, 'map') ? <MapScreen g={g} /> : <Locked g={g} f="map" />)}
        {tab === 'garden' && <Garden g={g} />}
        {tab === 'shadows' && (unlocked(g, 'shadows') ? <Shadows g={g} /> : <Locked g={g} f="shadows" />)}
        {tab === 'journal' && (unlocked(g, 'journal') ? <Journal g={g} /> : <Locked g={g} f="journal" />)}
      </main>

      <button className="fab" onClick={() => nav.open({ kind: 'inbox' })} aria-label="Трюм: записать мысль">
        <Icon name="plus" size={28} />
      </button>

      {sheet && <DaySheetsHost g={g} sheet={sheet} />}
      {overlay?.kind === 'focus' && <FocusOverlay g={g} taskId={overlay.taskId} minutes={overlay.minutes} />}
      {overlay?.kind === 'wave' && <WaveOverlay g={g} shadowId={overlay.shadowId} />}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.action && (
            <button className="toast-action" onClick={() => { toast.action?.run(); nav.hideToast() }}>{toast.action.label}</button>
          )}
        </div>
      )}
    </div>
  )
}
