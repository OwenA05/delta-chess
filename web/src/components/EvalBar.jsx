import { formatScore, winChance } from '../lib/rating.js'

export default function EvalBar({ line, flipped }) {
  const white = line ? winChance(line) * 100 : 50
  return (
    <div className={`eval-bar ${flipped ? 'flipped' : ''}`} title="Who is winning">
      <div className="eval-white" style={{ height: `${white}%` }} />
      {line && <span className={white >= 50 ? 'on-white' : 'on-black'}>{formatScore(line)}</span>}
    </div>
  )
}
