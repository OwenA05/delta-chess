import { formatScore, winChance } from '../lib/rating.js'

// `score` is what to write on it, if not the score from White's side.
export default function EvalBar({ line, flipped, score }) {
  const white = line ? winChance(line) * 100 : 50
  return (
    <div className={`eval-bar ${flipped ? 'flipped' : ''} ${line ? '' : 'waiting'}`} title="Who is winning">
      <div className="eval-white" style={{ height: `${white}%` }} />
      {line && <span className={white >= 50 ? 'on-white' : 'on-black'}>{score ?? formatScore(line)}</span>}
    </div>
  )
}
