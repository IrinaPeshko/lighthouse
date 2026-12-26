import { useEffect, useState } from 'react'
import type { Rec, ThoughtData } from '../../shared/domain/types'
import { Act, shellsToday, type Game } from '../model'
import { nav } from '../nav'
import { SHELLS } from '../texts/ru'
import { phaseOf } from '../scene/Scene'

const OPEN_KEY = 'mayak.shellsOpen'

type Variant = 'scallop' | 'cowrie' | 'clam' | 'spiral'
const VARIANTS: Variant[] = ['scallop', 'spiral', 'clam', 'cowrie']

/** Гребешок: веер с волнистым краем и рёбрышками, у основания «ушки». Строится один раз. */
const SCALLOP = (() => {
  const cx = 12
  const cy = 19
  const r = 9.6
  const n = 8
  const a0 = (205 * Math.PI) / 180
  const a1 = (335 * Math.PI) / 180
  const pt = (a: number, rr: number) => [cx + rr * Math.cos(a), cy + rr * Math.sin(a)] as const
  const f = (v: number) => v.toFixed(2)
  const edge = Array.from({ length: n + 1 }, (_, i) => pt(a0 + ((a1 - a0) * i) / n, r))
  let body = `M${cx} ${cy} L${f(edge[0]![0])} ${f(edge[0]![1])}`
  for (let i = 0; i < n; i++) {
    const [qx, qy] = pt(a0 + ((a1 - a0) * (i + 0.5)) / n, r + 1.5)
    body += ` Q${f(qx)} ${f(qy)} ${f(edge[i + 1]![0])} ${f(edge[i + 1]![1])}`
  }
  body += ' Z'
  const ribs = edge.slice(1, -1).map(([x, y]) => `M${cx} ${cy - 0.6} L${f(x)} ${f(y)}`).join(' ')
  return { body, ribs, ears: `M8.4 19.6 L12 17.8 L15.6 19.6 L14.8 21.4 H9.2 Z` }
})()

/** Нарисованная ракушка. Цвета из переменных темы, без янтарного: он только для света. */
export function ShellIcon({ variant = 'scallop', className }: { variant?: Variant; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`shell-icon ${className ?? ''}`} aria-hidden="true">
      {variant === 'scallop' && (
        <>
          <path d={SCALLOP.ears} className="shell-body" />
          <path d={SCALLOP.body} className="shell-body" />
          <path d={SCALLOP.ribs} className="shell-line" />
        </>
      )}
      {variant === 'clam' && (
        <>
          <path d="M3.5 17C3.5 10 7.3 5.5 12 5.5S20.5 10 20.5 17Z" className="shell-body" />
          <path d="M6.3 17C6.3 12 8.8 8.6 12 8.6S17.7 12 17.7 17M9 17C9 14 10.3 11.8 12 11.8S15 14 15 17" className="shell-line" />
          <path d="M10 17h4v1.6h-4z" className="shell-body" />
        </>
      )}
      {variant === 'spiral' && (
        <>
          <path d="M12 20.5C6.6 20.5 4 16.2 4.4 12.2 4.9 7.6 8.8 4.4 13 4.8c4 .4 6.6 3.9 5.8 7.6-.7 3.3-4.2 4.6-6.5 3-1.9-1.3-1.6-4.2.5-4.8 1.6-.5 2.9.6 2.6 2" className="shell-body" />
          <path d="M18.8 12.4c-.7 3.3-4.2 4.6-6.5 3-1.9-1.3-1.6-4.2.5-4.8 1.6-.5 2.9.6 2.6 2M12 20.5c2.3-.3 4.6-1.6 5.8-3.6" className="shell-line" />
        </>
      )}
      {variant === 'cowrie' && (
        <>
          <ellipse cx="12" cy="12" rx="8.5" ry="6" transform="rotate(-25 12 12)" className="shell-body" />
          <path d="M6.4 15.2C9.6 13.8 13.4 11.4 17.6 8.8" className="shell-line" />
          <path d="M8.6 15.4l-.4-1M10.8 14.2l-.4-1M13 12.9l-.4-1M15.2 11.5l-.4-1" className="shell-line" />
        </>
      )}
    </svg>
  )
}

const variantFor = (id: string, i: number): Variant => VARIANTS[(i + id.length) % VARIANTS.length] ?? 'scallop'

function readOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) === '1'
  } catch {
    return false
  }
}

function useShellsOpen(): [boolean, (v: boolean) => void] {
  const [open, setOpenState] = useState(readOpen)
  useEffect(() => {
    const on = () => setOpenState(readOpen())
    window.addEventListener('mayak-shells', on)
    return () => window.removeEventListener('mayak-shells', on)
  }, [])
  const setOpen = (v: boolean) => {
    try {
      localStorage.setItem(OPEN_KEY, v ? '1' : '0')
    } catch {
      /* хранилище недоступно */
    }
    setOpenState(v)
    window.dispatchEvent(new Event('mayak-shells'))
  }
  return [open, setOpen]
}

/** Полоса песка под сценой. Число ракушек не пишется — только силуэты. */
export function SandStrip({ g, hour }: { g: Game; hour: number }) {
  const { shown } = shellsToday(g)
  // Песок темнеет вместе с небом сцены: вечером и ночью он прохладный.
  const phase = phaseOf(hour)
  const [, setOpen] = useShellsOpen()
  if (!shown.length) return null
  return (
    <button
      className={`sand ${phase}`}
      onClick={() => {
        setOpen(true)
        requestAnimationFrame(() => document.getElementById('shells')?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
      }}
      aria-label="Ракушки на песке — открыть список"
    >
      <svg viewBox="0 0 400 26" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 8C80 2 160 12 240 6S360 2 400 8V26H0Z" className="sand-ground" />
      </svg>
      <span className="sand-shells" aria-hidden="true">
        {shown.map((t, i) => (
          <span key={t.id} className="sand-shell" style={{ left: `${12 + i * 17}%`, transform: `rotate(${(i % 3) * 14 - 14}deg)` }}>
            <ShellIcon variant={variantFor(t.id, i)} />
          </span>
        ))}
      </span>
    </button>
  )
}

/** Свёрнутая строка «Ракушки» на «Сегодня»: до пяти мелочей, без счётчика и без упрёков. */
export function ShellsRow({ g }: { g: Game }) {
  const { shown, more } = shellsToday(g)
  const [open, setOpen] = useShellsOpen()
  if (!shown.length) return null
  return (
    <section id="shells" className="shells">
      <button className="shells-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="list-title flat">Ракушки</span>
        <span className="shells-peek" aria-hidden="true">
          {!open && shown.slice(0, 3).map((t, i) => (
            <ShellIcon key={t.id} variant={variantFor(t.id, i)} />
          ))}
        </span>
        <span className={`chev${open ? ' up' : ''}`} aria-hidden="true">›</span>
      </button>
      {open && (
        <div className="shells-list">
          {shown.map((t) => <ShellItem key={t.id} g={g} t={t} />)}
          {more && <button className="quiet-link" onClick={() => nav.open({ kind: 'inbox' })}>{SHELLS.all}</button>}
        </div>
      )}
    </section>
  )
}

interface Grain { x: number; y: number; dx: number; dy: number; delay: number; size: number; tone: number }

/** Песчинки, на которые рассыпается ракушка: слева направо, ветер уносит вправо и чуть вверх. */
function makeGrains(width: number, height: number, seed: string): Grain[] {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const rnd = () => ((h = (h * 1103515245 + 12345) >>> 0) / 0xffffffff)
  return Array.from({ length: 64 }, () => {
    const x = rnd() * width
    return {
      x,
      y: height / 2 + (rnd() - 0.5) * height * 0.7,
      dx: 40 + rnd() * 90,
      dy: -28 + rnd() * 30,
      delay: (x / width) * 0.4 + rnd() * 0.08,
      size: 1.6 + rnd() * 2.6,
      tone: Math.floor(rnd() * 4),
    }
  })
}

function ShellItem({ g, t }: { g: Game; t: Rec<ThoughtData> }) {
  const [grains, setGrains] = useState<Grain[] | null>(null)
  const done = (e: React.MouseEvent<HTMLButtonElement>) => {
    const row = e.currentTarget.parentElement
    const title = row?.querySelector('.item-title')
    const width = title ? title.getBoundingClientRect().right - row!.getBoundingClientRect().left : 200
    setGrains(makeGrains(Math.max(60, width), row?.getBoundingClientRect().height ?? 56, t.id))
    // Ракушка рассыпается песком; несколько секунд можно вернуть.
    window.setTimeout(async () => {
      await Act.shellDone(t.id, g.today)
      nav.toast(SHELLS.done, { label: 'Вернуть', run: () => void Act.shellUndo(t.id) })
    }, 1000)
  }
  return (
    <div className={`item shell-item${grains ? ' blowing' : ''}`}>
      <button className="tick shell-tick" onClick={done} disabled={!!grains} aria-label={`Сделано: ${t.data.text}`}>
        <ShellIcon variant="scallop" />
      </button>
      <button className="item-text" onClick={() => nav.open({ kind: 'entry', id: t.id })} aria-label={`Изменить: ${t.data.text}`} disabled={!!grains}>
        <span className="item-title">{t.data.text}</span>
        {t.data.occasion && <span className="item-sub">{t.data.occasion}</span>}
      </button>
      {grains && (
        <span className="grains" aria-hidden="true">
          {grains.map((p, k) => (
            <span
              key={k}
              className={`grain tone${p.tone}`}
              style={{ left: p.x, top: p.y, width: p.size, height: p.size, animationDelay: `${p.delay}s`, ['--dx' as string]: `${p.dx}px`, ['--dy' as string]: `${p.dy}px` }}
            />
          ))}
        </span>
      )}
    </div>
  )
}
