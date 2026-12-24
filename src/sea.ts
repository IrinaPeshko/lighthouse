import { settings } from './db/store'

let ctx: AudioContext | undefined
let nodes: { src: AudioBufferSourceNode; gain: GainNode; lfo: OscillatorNode } | undefined

/** Звук моря без файлов: коричневый шум через фильтр, громкость медленно дышит, как прибой. */
export function startSea(): void {
  if (nodes || settings()?.sound === false) return
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
    const len = ctx.sampleRate * 4
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buf.getChannelData(0)
    let last = 0
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
      data[i] = last * 3.5
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 650
    const gain = ctx.createGain()
    gain.gain.value = 0
    gain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 2)
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.09
    const depth = ctx.createGain()
    depth.gain.value = 0.1
    lfo.connect(depth).connect(gain.gain)
    src.connect(filter).connect(gain).connect(ctx.destination)
    src.start()
    lfo.start()
    nodes = { src, gain, lfo }
  } catch {
    nodes = undefined
  }
}

export function stopSea(): void {
  if (!nodes || !ctx) return
  const { src, gain, lfo } = nodes
  nodes = undefined
  gain.gain.cancelScheduledValues(ctx.currentTime)
  gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime)
  gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.8)
  setTimeout(() => {
    src.stop()
    lfo.stop()
  }, 900)
}

export const seaPlaying = () => !!nodes
