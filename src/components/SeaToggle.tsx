import { useEffect, useState } from 'react'
import { settings } from '../db/store'
import { Act } from '../model'
import { startSea, stopSea } from '../sea'

/** Переключатель звука моря для фокуса и волны. Помнит выбор, выключается вместе с общим звуком. */
export function SeaToggle() {
  const [on, setOn] = useState(() => !!settings()?.seaSound && settings()?.sound !== false)
  useEffect(() => {
    if (on) startSea()
    else stopSea()
  }, [on])
  useEffect(() => () => stopSea(), [])
  if (settings()?.sound === false) return null
  return (
    <button className="btn small ghost light" aria-pressed={on} onClick={() => { setOn(!on); void Act.setSettings({ seaSound: !on }) }}>
      {on ? 'Выключить звук моря' : 'Звук моря'}
    </button>
  )
}
