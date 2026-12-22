import { RATINGS } from '../lib/rating.js'
import { Piece } from './pieces.jsx'

const NAMES = { won: 'Won', lost: 'Lost', draw: 'Draw' }
const deep = ({ color }) => `color-mix(in srgb, ${color} 82%, #1d1e20)`
const COLORS = { won: deep(RATINGS.best), lost: deep(RATINGS.blunder) }

// How a game went for you: your king, on the color of a best move if you won or a blunder if you lost.
export default function Outcome({ result, color }) {
  const label = `${NAMES[result]} as ${color === 'w' ? 'White' : 'Black'}`
  return (
    <span className="outcome" style={{ background: COLORS[result] }} role="img" aria-label={label} title={label}>
      <Piece type="k" color={color} aria-hidden="true" />
    </span>
  )
}
