import { addDays, weekday, type LocalDate } from '../../shared/domain/dates'
import { PickerInput } from './ui'

const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

export const shortDay = (d: LocalDate) => `${WD[weekday(d)]} ${Number(d.slice(8))}`

/** Выбор дня для дела: ближайшая неделя кнопками, остальное — полем даты. */
export function DatePick({ today, value, onChange, allowNone = true }: { today: LocalDate; value: LocalDate | null; onChange: (d: LocalDate | null) => void; allowNone?: boolean }) {
  const near = Array.from({ length: 7 }, (_, i) => addDays(today, i))
  const label = (d: LocalDate, i: number) => (i === 0 ? 'Сегодня' : i === 1 ? 'Завтра' : shortDay(d))
  const other = value !== null && !near.includes(value)
  return (
    <div className="field">
      <p className="label">Когда</p>
      <div className="chips" role="radiogroup" aria-label="День">
        {near.map((d, i) => (
          <button key={d} type="button" role="radio" aria-checked={value === d} className={`chip${value === d ? ' on' : ''}`} onClick={() => onChange(d)}>
            {label(d, i)}
          </button>
        ))}
        {allowNone && (
          <button type="button" role="radio" aria-checked={value === null} className={`chip${value === null ? ' on' : ''}`} onClick={() => onChange(null)}>
            Без даты
          </button>
        )}
      </div>
      <div className={`date-other${other ? ' on' : ''}`}>
        <span className="date-other-label">Другая дата</span>
        <PickerInput type="date" min={today} value={other ? value : ''} onChange={(v) => onChange(v || null)} placeholder="Выбрать в календаре" label="Другая дата" />
      </div>
    </div>
  )
}
