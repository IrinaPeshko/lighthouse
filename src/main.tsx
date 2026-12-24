import '@fontsource/golos-text/cyrillic-400.css'
import '@fontsource/golos-text/cyrillic-500.css'
import '@fontsource/golos-text/cyrillic-600.css'
import '@fontsource/golos-text/latin-400.css'
import '@fontsource/golos-text/latin-600.css'
import '@fontsource/literata/cyrillic-500.css'
import '@fontsource/literata/cyrillic-400-italic.css'
import '@fontsource/literata/latin-500.css'
import './app.css'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import { Store, todayDate } from './db/store'
import { Act } from './model'
import { Sync } from './sync/sync'

let applyUpdate: (() => void) | null = null
const updateListeners = new Set<() => void>()

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const update = registerSW({
    // Новая версия не прерывает ввод: тихая подсказка «Обновить», иначе применится при следующем запуске.
    onNeedRefresh() {
      applyUpdate = () => void update(true)
      for (const l of updateListeners) l()
    },
  })
}

function Root() {
  const [update, setUpdate] = useState<(() => void) | null>(applyUpdate)
  useEffect(() => {
    const l = () => setUpdate(() => applyUpdate)
    updateListeners.add(l)
    return () => void updateListeners.delete(l)
  }, [])
  return <App update={update} />
}

async function boot() {
  await Store.load()
  if (import.meta.env.DEV && location.hash === '#demo') await Act.demoIfEmpty(todayDate())
  await Act.ensureSettings(todayDate())
  void navigator.storage?.persist?.()
  void Sync.init()
  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  )
}

void boot()
