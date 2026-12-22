import { PROMOTIONS } from '../lib/board.js'
import { Piece } from './pieces.jsx'

// The pieces a pawn can turn into. Calls onPick with a letter like "q".
export default function Promotion({ color, onPick, className = '' }) {
  return (
    <div className={`promote ${className}`}>
      {Object.entries(PROMOTIONS).map(([piece, name]) => (
        <button key={piece} aria-label={name} title={name} onClick={() => onPick(piece)}>
          <Piece type={piece} color={color} width="44" height="44" />
        </button>
      ))}
    </div>
  )
}
