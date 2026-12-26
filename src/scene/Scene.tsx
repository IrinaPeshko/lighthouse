import { memo } from 'react'
import type { Weather } from '../../shared/domain/seasons'

export interface SceneProps {
  hour: number
  /** 0..1 — насколько далеко виден луч сегодня. */
  beam: number
  lit: boolean
  level: number
  trees: number[]
  fog: number
  islands: number[]
  finds: number
  compact?: boolean
  weather?: Weather
  tint?: string
}

export type Phase = 'dawn' | 'day' | 'dusk' | 'night'
export const phaseOf = (h: number): Phase => (h >= 5 && h < 8.5 ? 'dawn' : h >= 8.5 && h < 17.5 ? 'day' : h >= 17.5 && h < 20.5 ? 'dusk' : 'night')

const SKY: Record<Phase, [string, string, string]> = {
  dawn: ['#3B4A6B', '#C98E7A', '#F2C9A0'],
  day: ['#8DB3CC', '#BFD5E0', '#E8EEF0'],
  dusk: ['#2B3556', '#8A5C6E', '#D9937A'],
  night: ['#060D18', '#0E1B2C', '#1B2D45'],
}
const SEA: Record<Phase, [string, string]> = {
  dawn: ['#4F6680', '#24364E'],
  day: ['#5F8CA6', '#2E5470'],
  dusk: ['#3B4A66', '#1A2740'],
  night: ['#13243A', '#08121F'],
}

const TREE_SLOTS: [number, number][] = [[128, 170], [262, 168], [108, 180], [284, 178], [146, 182], [244, 183], [92, 188], [302, 188]]

function Tree({ x, y, stage, color }: { x: number; y: number; stage: number; color: string }) {
  if (stage === 0)
    return (
      <g transform={`translate(${x} ${y})`}>
        <ellipse cx="0" cy="0" rx="5" ry="2" fill="#6B5A44" />
        <path d="M0 0v-4M0 -3c1.5-1.5 3-1.5 3.5-1" stroke={color} strokeWidth="1.4" fill="none" strokeLinecap="round" />
      </g>
    )
  if (stage === 1)
    return (
      <g transform={`translate(${x} ${y})`}>
        <path d="M0 0v-9" stroke="#5B4632" strokeWidth="1.6" />
        <ellipse cx="-3" cy="-8" rx="3.5" ry="2" fill={color} transform="rotate(-25 -3 -8)" />
        <ellipse cx="3" cy="-10" rx="3.5" ry="2" fill={color} transform="rotate(25 3 -10)" />
      </g>
    )
  if (stage === 2)
    return (
      <g transform={`translate(${x} ${y})`}>
        <circle cx="-5" cy="-6" r="6" fill={color} />
        <circle cx="5" cy="-6" r="6" fill={color} />
        <circle cx="0" cy="-10" r="7" fill={color} opacity=".92" />
      </g>
    )
  const tree = (dx: number, s: number) => (
    <g transform={`translate(${dx} 0) scale(${s})`} key={dx}>
      <path d="M0 0v-12" stroke="#5B4632" strokeWidth="2.4" />
      <path d="M0 -34L-10 -8H10Z" fill={color} />
      <path d="M0 -40L-8 -18H8Z" fill={color} opacity=".85" />
    </g>
  )
  return <g transform={`translate(${x} ${y})`}>{stage === 3 ? tree(0, 0.8) : [tree(-9, 0.7), tree(9, 0.75), tree(0, 0.9)]}</g>
}

/** Остров с маяком. Состояние передаётся формой и подписью рядом, а не только цветом. */
export const Scene = memo(function Scene({ hour, beam, lit, level, trees, fog, islands, finds, compact, weather = 'clear', tint }: SceneProps) {
  const phase = phaseOf(hour)
  const [s1, s2, s3] = SKY[phase]
  const [w1, w2] = SEA[phase]
  const dark = phase === 'night' || phase === 'dusk'
  const ink = dark ? '#0B1624' : '#22384F'
  const land = dark ? '#2F4A3C' : '#5E8C6A'
  const land2 = dark ? '#243B30' : '#4A7457'
  const leaf = dark ? '#4E7A5C' : '#3F6E4E'
  const beamLen = 60 + beam * 300
  const label = `Остров: уровень маяка ${level}, ${lit ? 'огонь горит' : 'огонь ещё не зажжён'}, деревьев ${trees.length}`

  return (
    <svg className={`scene${compact ? ' compact' : ''}`} viewBox="0 0 400 230" role="img" aria-label={label} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={s1} />
          <stop offset=".6" stopColor={s2} />
          <stop offset="1" stopColor={s3} />
        </linearGradient>
        <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={w1} />
          <stop offset="1" stopColor={w2} />
        </linearGradient>
        <linearGradient id="beam" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#F5B84B" stopOpacity=".75" />
          <stop offset="1" stopColor="#F5B84B" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="glow">
          <stop offset="0" stopColor="#FFE3A3" stopOpacity=".95" />
          <stop offset="1" stopColor="#F5B84B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="aurora" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5E8C6A" stopOpacity="0" />
          <stop offset=".5" stopColor="#7FC4A0" stopOpacity=".5" />
          <stop offset="1" stopColor="#A9B8C6" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect width="400" height="230" fill="url(#sky)" />
      {phase === 'night' &&
        [[30, 20], [70, 45], [120, 15], [170, 38], [220, 12], [300, 30], [350, 18], [380, 50], [255, 55], [90, 70]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i % 3 ? 0.8 : 1.2} fill="#F3EDE0" className="star" style={{ animationDelay: `${i * 0.4}s` }} />
        ))}
      {level >= 10 && dark && <path className="aurora" d="M0 40C80 10 140 70 220 30S340 20 400 45V70C320 50 260 90 200 60S70 40 0 75Z" fill="url(#aurora)" />}
      {phase === 'day' && <circle cx="330" cy="42" r="16" fill="#F6EBD2" opacity=".9" />}
      {phase === 'dawn' && <circle cx="60" cy="118" r="18" fill="#F7D9A8" opacity=".85" />}
      {phase === 'dusk' && <circle cx="345" cy="112" r="17" fill="#F0B48A" opacity=".8" />}
      {phase === 'night' && <path d="M335 30a12 12 0 1 0 10 18a10 10 0 1 1-10-18z" fill="#F3EDE0" opacity=".85" />}

      {tint && <rect width="400" height="120" fill={tint} opacity=".08" />}
      {weather === 'wind' && (
        <g className="clouds" fill={dark ? '#2A3A52' : '#F3EDE0'} opacity={dark ? 0.7 : 0.75}>
          <g className="c1"><ellipse cx="80" cy="40" rx="34" ry="9" /><ellipse cx="100" cy="34" rx="20" ry="9" /></g>
          <g className="c2"><ellipse cx="260" cy="60" rx="40" ry="8" /><ellipse cx="240" cy="55" rx="18" ry="8" /></g>
          <g className="c1"><ellipse cx="350" cy="28" rx="26" ry="7" /></g>
        </g>
      )}
      {weather === 'stars' && dark && (
        <g className="shooting" stroke="#F3EDE0" strokeWidth="1" strokeLinecap="round">
          <path className="s1" d="M60 20l24 10" />
          <path className="s2" d="M250 15l28 12" />
        </g>
      )}
      {weather === 'rain' && <rect width="400" height="230" fill="#22384F" opacity=".12" />}

      {/* Острова целей на горизонте: проявляются из тумана по главам */}
      {islands.slice(0, 3).map((p, i) => {
        const x = [40, 330, 205][i] ?? 40
        const w = [46, 52, 30][i] ?? 40
        return (
          <g key={i} opacity={0.35 + 0.65 * p}>
            <path d={`M${x - w / 2} 121Q${x - w / 4} ${108 - p * 4} ${x} ${106 - p * 6}T${x + w / 2} 121Z`} fill={dark ? '#1E3344' : '#6F8FA0'} />
            {p >= 1 && <circle cx={x} cy={102 - p * 6} r="2" fill="#F5B84B" />}
            <ellipse cx={x} cy="114" rx={w * 0.7} ry="8" fill="#A9B8C6" opacity={0.6 * (1 - p)} />
          </g>
        )
      })}

      <rect y="120" width="400" height="110" fill="url(#sea)" />
      <g className="waves" stroke={dark ? '#3A5675' : '#9DBBCC'} strokeWidth="1" fill="none" opacity=".55">
        <path className="w1" d="M-40 140q10-4 20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0" />
        <path className="w2" d="M-40 158q12-4 24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0" />
        <path className="w1" d="M-40 205q14-5 28 0t28 0t28 0t28 0t28 0t28 0t28 0t28 0t28 0t28 0t28 0t28 0t28 0t28 0t28 0t28 0" />
      </g>

      {/* Луч: тем дальше, чем больше сделано сегодня */}
      {lit && (
        <g className="beam">
          <path d={`M200 74L${200 + beamLen} ${54 - beam * 30}L${200 + beamLen} ${94 + beam * 30}Z`} fill="url(#beam)" />
          <path d={`M200 74L${200 - beamLen * 0.6} ${60 - beam * 18}L${200 - beamLen * 0.6} ${88 + beam * 18}Z`} fill="url(#beam)" opacity=".45" />
        </g>
      )}

      {/* Остров слоями, как бумажная аппликация */}
      <path d="M60 196C90 160 140 150 200 148S320 162 345 196Z" fill={land2} />
      <path d="M80 196C110 170 150 162 200 160S300 170 324 196Z" fill={land} />
      <path d="M60 196H345L338 206H68Z" fill={ink} opacity=".35" />

      {level >= 3 && (
        <g fill="#6B5A44">
          <rect x="300" y="190" width="60" height="4" />
          {[305, 320, 335, 350].map((x) => <rect key={x} x={x} y="193" width="3" height="12" />)}
        </g>
      )}
      {level >= 6 && (
        <g transform="translate(372 196)">
          <path d="M-14 0h28l-5 7h-18z" fill="#5B4632" />
          <path d="M0 0v-22M0 -22l12 18H0z" stroke="#5B4632" fill="#F3EDE0" strokeWidth="1" />
        </g>
      )}
      {level >= 2 && (
        <g transform="translate(160 150)">
          <rect x="0" y="0" width="22" height="14" fill="#E9DFCB" />
          <path d="M-3 1L11 -10L25 1Z" fill="#7A4E3A" />
          <rect x="8" y="5" width="6" height="9" fill="#5B4632" />
          {dark && <rect x="2" y="3" width="4" height="4" fill="#F5B84B" opacity=".85" />}
        </g>
      )}
      {level >= 5 && (
        <g transform="translate(290 150)" className="mill">
          <path d="M-5 14L-3 -6H3L5 14Z" fill="#E9DFCB" />
          <g className="blades" style={{ transformOrigin: '0px -6px' }}>
            <path d="M0 -6L0 -22M0 -6L16 -6M0 -6L0 10M0 -6L-16 -6" stroke="#6B5A44" strokeWidth="2" />
          </g>
        </g>
      )}
      {level >= 8 && (
        <g transform="translate(96 160)">
          <rect x="-7" y="0" width="14" height="12" fill="#E9DFCB" />
          <path d="M-8 0a8 8 0 0 1 16 0z" fill="#A9B8C6" />
        </g>
      )}

      {trees.slice(0, TREE_SLOTS.length).map((st, i) => {
        const [x, y] = TREE_SLOTS[i] ?? [0, 0]
        return <g key={i} transform={`translate(${x} ${y}) scale(1.5) translate(${-x} ${-y})`}><Tree x={x} y={y} stage={st} color={leaf} /></g>
      })}

      {Array.from({ length: Math.min(finds, 5) }, (_, i) => (
        <circle key={i} cx={150 + i * 22} cy={188 + (i % 2) * 3} r="1.8" fill="#F3EDE0" opacity=".8" />
      ))}

      {/* Маяк */}
      <g>
        <path d="M188 162L192 82H208L212 162Z" fill="#F3EDE0" />
        <path d="M189.4 134L190.6 112H209.4L210.6 134Z" fill="#B5543E" opacity=".85" />
        <path d="M191.2 98L191.6 90H208.4L208.8 98Z" fill="#B5543E" opacity=".85" />
        <rect x="186" y="80" width="28" height="4" fill={ink} />
        <rect x="192" y="66" width="16" height="14" fill={lit ? '#FFE3A3' : '#3A4A5C'} stroke={ink} strokeWidth="1.5" />
        <path d="M189 66L200 56L211 66Z" fill={ink} />
        <rect x="196" y="146" width="8" height="16" fill={ink} opacity=".75" />
        {lit && <circle cx="200" cy="73" r="22" fill="url(#glow)" className="glow" />}
      </g>

      {/* Лис Фонарь */}
      <g transform="translate(213 158)">
        <ellipse cx="10" cy="-0.8" rx="8.5" ry="4.2" fill="#C9774A" />
        <path d="M13 -4C15 -5 17 -5 18 -3.6L17 -1.4L13 -1.6Z" fill="#C9774A" />
        <path d="M16 -3.5C15 -8.5 18 -11.5 22 -11.5C25 -11.5 27 -9.8 28 -8L32 -6.4C31 -5 29 -4.4 27 -4.4C24 -3 19 -1.8 16 -3.5Z" fill="#C9774A" />
        <path d="M18.4 -10.2L18.8 -16L22.2 -11.4ZM22 -11.4L24.6 -16L25.6 -10.6Z" fill="#C9774A" />
        <path d="M19.4 -11L19.6 -14L21.2 -11.6ZM23.2 -11.2L24.5 -13.8L24.9 -10.9Z" fill="#6E3A22" />
        <path d="M24 -4.6C26.5 -4.6 29.5 -4.8 31.6 -6C30 -3.8 27 -3 24 -2.8C21 -1 18 -1 16.4 -2.6C18.6 -2.6 21.6 -3.4 24 -4.6Z" fill="#F3EDE0" />
        <path d="M15 -1.6C18 -2 22 -1.8 25.6 -1.2C26.4 -0.6 26.4 0.8 25.6 1.4C22 1.8 18 1.8 15 1.4Z" fill="#C9774A" />
        <path d="M24.2 -1.4C25.4 -1.2 26.4 -0.6 26.4 0.3C26.4 1 26 1.3 25.6 1.4L24.2 1.6Z" fill="#4A2A1A" />
        <circle cx="32" cy="-6.4" r="1" fill={ink} />
        <circle cx="24.4" cy="-8.4" r=".9" fill={ink} />
        {/* Хвост обёрнут вокруг лап, кончик светлый */}
        <path d="M3 -3.4C-3 -3.6 -5.4 0.6 -2.4 3C2.6 5 12 4.6 18.4 3.2C18.4 1.8 16.4 1.4 14 1.8C9 2.4 4.4 2 2.8 0.6C1.6 -0.6 1.8 -2.4 3 -3.4Z" fill="#B5643B" />
        <path d="M14 1.8C16.4 1.4 18.4 1.8 18.4 3.2C17 3.6 15.2 3.9 13.4 4C12.8 3.1 13 2.2 14 1.8Z" fill="#F3EDE0" />
      </g>

      {/* Туман Теней: редеет, когда тяга переживается */}
      {fog > 0 && (
        <g className="fog" opacity={fog}>
          <ellipse cx="80" cy="170" rx="120" ry="18" fill="#A9B8C6" opacity=".55" />
          <ellipse cx="330" cy="150" rx="110" ry="16" fill="#A9B8C6" opacity=".45" />
          <ellipse cx="200" cy="200" rx="160" ry="14" fill="#C6D0D9" opacity=".4" />
        </g>
      )}
      {weather === 'mist' && (
        <g className="mist" fill="#F3EDE0" opacity={dark ? 0.12 : 0.35}>
          <rect x="-20" y="112" width="440" height="10" rx="5" />
          <rect x="-40" y="128" width="300" height="6" rx="3" />
        </g>
      )}
      {weather === 'rain' && (
        <g className="rain" stroke={dark ? '#7F9CC4' : '#E8EEF0'} strokeWidth=".8" opacity=".55">
          {Array.from({ length: 36 }, (_, i) => (
            <path key={i} d={`M${(i * 37) % 410} ${(i * 53) % 200}l-4 12`} style={{ animationDelay: `${(i % 6) * 0.15}s` }} />
          ))}
        </g>
      )}
    </svg>
  )
})
