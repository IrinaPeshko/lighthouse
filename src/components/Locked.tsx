import { UNLOCK_DAY, dayNumber, type Feature } from '../../shared/domain/unlock'
import { Act, type Game } from '../model'
import { UNLOCK_TEXT } from '../texts/ru'

/** Раздел ещё в тумане: откроется сам в свой день первой недели или сейчас — по нажатию. */
export function Locked({ g, f }: { g: Game; f: Feature }) {
  const left = UNLOCK_DAY[f] - dayNumber(g.settings.created, g.today)
  const t = UNLOCK_TEXT[f]
  return (
    <div className="screen locked-screen">
      <h1>{t?.title}</h1>
      <p className="lead">{t?.text}</p>
      <p>Чтобы не перегружать первую неделю, разделы открываются постепенно. Этот откроется {left === 1 ? 'завтра' : `через ${left} ${left < 5 ? 'дня' : 'дней'}`}.</p>
      <button className="btn" onClick={() => Act.unlock(g, f)}>Открыть сейчас</button>
    </div>
  )
}
