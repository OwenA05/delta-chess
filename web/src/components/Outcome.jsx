import { Piece } from './pieces.jsx'

const NAMES = { won: 'Won', lost: 'Lost', draw: 'Draw' }

// How a game went for you: your king, which is knocked over if you lost.
export default function Outcome({ result, color }) {
  const label = `${NAMES[result]} as ${color === 'w' ? 'White' : 'Black'}`
  return (
    <span className={`outcome ${result}`} role="img" aria-label={label} title={label}>
      <Piece type="k" color={color} aria-hidden="true" />
    </span>
  )
}
