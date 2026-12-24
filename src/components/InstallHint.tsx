import { useEffect, useState } from 'react'

interface BIPEvent extends Event { prompt: () => Promise<void> }

const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

/** Короткая подсказка по установке. В установленном приложении не показывается. */
export function InstallHint() {
  const [evt, setEvt] = useState<BIPEvent>()
  const [hidden, setHidden] = useState(() => {
    try {
      return standalone() || localStorage.getItem('mayak.installHint') === 'no'
    } catch {
      return standalone()
    }
  })
  useEffect(() => {
    const on = (e: Event) => { e.preventDefault(); setEvt(e as BIPEvent) }
    window.addEventListener('beforeinstallprompt', on)
    return () => window.removeEventListener('beforeinstallprompt', on)
  }, [])
  if (hidden) return null
  const ua = navigator.userAgent
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document)
  const android = /Android/.test(ua)
  const text = ios
    ? 'Установите Маяк: в Safari нажмите «Поделиться», затем «На экран „Домой“».'
    : android
      ? 'Установите Маяк: меню браузера → «Установить приложение» или «Добавить на главный экран».'
      : 'Маяк можно установить как программу: значок установки в адресной строке Chrome или Edge.'
  const close = () => {
    try {
      localStorage.setItem('mayak.installHint', 'no')
    } catch {
      /* хранилище недоступно */
    }
    setHidden(true)
  }
  return (
    <div className="install" role="note">
      <span>{text}</span>
      {evt && <button className="btn small primary" onClick={() => evt.prompt().then(close)}>Установить</button>}
      <button className="btn small ghost" onClick={close}>Понятно</button>
    </div>
  )
}
