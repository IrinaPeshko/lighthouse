import { settings } from './db/store'

let ctx: AudioContext | undefined

/** Тихий колокол и короткий отклик. Выключаются одной настройкой. */
export function chime(soft = false) {
  if (settings()?.sound === false) return
  try {
    navigator.vibrate?.(soft ? 8 : 14)
  } catch {
    /* вибрация недоступна */
  }
  try {
    ctx ??= new AudioContext()
    const t = ctx.currentTime
    for (const [freq, vol] of soft ? [[880, 0.04]] : [[784, 0.05], [1176, 0.025]]) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq ?? 880
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(vol ?? 0.04, t + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.4)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 1.5)
    }
  } catch {
    /* звук недоступен */
  }
}
