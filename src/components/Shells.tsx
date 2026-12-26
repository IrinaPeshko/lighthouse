import { useEffect, useState } from 'react'
import type { Rec, ThoughtData } from '../../shared/domain/types'
import { Act, shellsToday, type Game } from '../model'
import { nav } from '../nav'
import { SHELLS } from '../texts/ru'

const OPEN_KEY = 'mayak.shellsOpen'

/** Силуэты ракушек: четыре формы, без янтарного цвета. */
const SHAPES = [
  'M0 6C0 2 3 0 6 0s6 2 6 6c0 2-1 3-2 4H2C1 9 0 8 0 6zM3 9l1-7M6 9V1M9 9L8 2',
  'M6 0c3 0 6 3 6 6s-3 5-6 5-6-2-6-5 3-6 6-6zM6 3c1.5 0 3 1.4 3 3S7.5 8 6 8 3 7 3 6',
  'M1 10C0 6 2 1 7 0c2 2 4 6 4 10zM4 9l2-7M7 9l1-6',
  'M0 5c2-4 9-6 12-2-1 4-5 7-9 6C1 8 0 7 0 5zM3 4c2-1 4-1 6 0',
]

export function shellShape(i: number) {
  return SHAPES[i % SHAPES.length] ?? SHAPES[0]!
}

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
export function SandStrip({ g }: { g: Game }) {
  const { shown } = shellsToday(g)
  const [, setOpen] = useShellsOpen()
  if (!shown.length) return null
  return (
    <button
      className="sand"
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
          <svg key={t.id} viewBox="-1 -1 14 13" className="sand-shell" style={{ left: `${12 + i * 17}%`, transform: `rotate(${(i % 3) * 14 - 14}deg)` }}>
            <path d={shellShape(i + t.id.length)} />
          </svg>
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
            <svg key={t.id} viewBox="-1 -1 14 13"><path d={shellShape(i + t.id.length)} /></svg>
          ))}
        </span>
        <span className={`chev${open ? ' up' : ''}`} aria-hidden="true">›</span>
      </button>
      {open && (
        <div className="shells-list">
          {shown.map((t, i) => <ShellItem key={t.id} g={g} t={t} i={i} />)}
          {more && <button className="quiet-link" onClick={() => nav.open({ kind: 'inbox' })}>{SHELLS.all}</button>}
        </div>
      )}
    </section>
  )
}

function ShellItem({ g, t, i }: { g: Game; t: Rec<ThoughtData>; i: number }) {
  const [washing, setWashing] = useState(false)
  const done = () => {
    setWashing(true)
    // Волна уносит ракушку; несколько секунд можно вернуть.
    window.setTimeout(async () => {
      await Act.shellDone(t.id, g.today)
      nav.toast(SHELLS.done, { label: 'Вернуть', run: () => void Act.shellUndo(t.id) })
    }, 600)
  }
  return (
    <div className={`item shell-item${washing ? ' washing' : ''}`}>
      <button className="tick shell-tick" onClick={done} disabled={washing} aria-label={`Сделано: ${t.data.text}`}>
        <svg viewBox="-1 -1 14 13" aria-hidden="true"><path d={shellShape(i + t.id.length)} /></svg>
      </button>
      <button className="item-text" onClick={() => nav.open({ kind: 'entry', id: t.id })} aria-label={`Изменить: ${t.data.text}`}>
        <span className="item-title">{t.data.text}</span>
        {t.data.occasion && <span className="item-sub">{t.data.occasion}</span>}
      </button>
    </div>
  )
}
