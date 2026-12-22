import { useId, useMemo } from 'react'
import { Chessboard } from 'react-chessboard'
import { ARROWS, BEST_ARROW, BOARD_LOOK, moveArrow } from '../lib/board.js'
import Badge from './Badge.jsx'
import Icon from './Icon.jsx'

const YOUR_ARROW = 'var(--wrong)'
// Two arrows to one square stop a bit earlier, so both heads can be seen.
const TWO_ARROWS = { ...ARROWS, sameTargetArrowLengthReducerDenominator: 3 }

// One mistake on a small board: your move in red, and the better one in green.
export default function Mistake({ mistake, onReview }) {
  const { fen, san, lan, best, number, rating, book, record } = mistake
  const id = useId().replace(/\W/g, '')
  const arrows = useMemo(() => [...moveArrow(lan, YOUR_ARROW), ...moveArrow(best.lan, BEST_ARROW)], [lan, best.lan])
  const game = `See the game: move ${number} against ${record.opponent.name}`
  return (
    <div className="mistake">
      <div className="board">
        <Chessboard
          options={{
            ...BOARD_LOOK,
            id: `mistake-${id}`,
            position: fen,
            boardOrientation: record.color === 'w' ? 'white' : 'black',
            showAnimations: false,
            allowDragging: false,
            allowDrawingArrows: false,
            showNotation: false,
            arrows,
            arrowOptions: TWO_ARROWS,
          }}
        />
      </div>
      <p className="mistake-moves">
        <span title="Your move"><Badge rating={rating} /> {san}</span>
        {book && <Badge rating="book" />}
        <span title="Best move"><Badge rating="best" /> {best.san}</span>
        <button onClick={() => onReview(mistake)} aria-label={game} title={game}><Icon name="review" /></button>
      </p>
    </div>
  )
}
