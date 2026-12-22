import { RATINGS } from '../lib/rating.js'
import { Piece } from './pieces.jsx'

const NAMES = { won: 'Won', lost: 'Lost', draw: 'Draw' }
const look = ({ color }) => ({ borderColor: color, background: `color-mix(in srgb, ${color} 48%, #1d1e20)` })
const LOOKS = { won: look(RATINGS.best), lost: look(RATINGS.blunder) }

// How a game went for you: your king, on a dark box outlined in the color of a best move if you won or a blunder if you lost.
export default function Outcome({ result, color }) {
  const label = `${NAMES[result]} as ${color === 'w' ? 'White' : 'Black'}`
  return (
    <span className="outcome" style={LOOKS[result]} role="img" aria-label={label} title={label}>
      <Piece type="k" color={color} aria-hidden="true" />
    </span>
  )
}
