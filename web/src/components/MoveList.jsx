import { useEffect, useRef } from 'react'
import Badge from './Badge.jsx'

// `reviews` is only for graded games. `ply` is how many moves are on the board. Moves after the
// first `own` are ones you tried out yourself. Without `onSelect` it's only for reading.
// `plain` leaves out the numbers and puts whoever moves first on the left, for a puzzle.
export default function MoveList({ moves, reviews, ply, onSelect, own = Infinity, plain = false }) {
  const box = useRef(null)
  const current = useRef(null)
  useEffect(() => {
    // Not scrollIntoView, which could also scroll the page away from the board.
    const list = box.current
    const move = current.current
    if (!move) return
    const top = move.parentElement.offsetTop
    if (top < list.scrollTop) list.scrollTop = top
    else if (top + move.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + move.offsetHeight - list.clientHeight + 10
  }, [ply, moves.length])

  const rows = []
  moves.forEach((move, index) => {
    const number = plain ? Math.floor(index / 2) : Number(move.before.split(' ')[5])
    if (rows.at(-1)?.number !== number) rows.push({ number, cells: {} })
    rows.at(-1).cells[plain ? 'wb'[index % 2] : move.color] = index
  })

  const cell = (index) => {
    if (index === undefined) return <span />
    const selected = ply === index + 1
    const Cell = onSelect ? 'button' : 'span'
    return (
      <Cell
        ref={selected ? current : null}
        className={`move ${selected ? 'selected' : ''} ${index >= own ? 'own' : ''}`}
        aria-current={selected || undefined}
        onClick={onSelect && (() => onSelect(index + 1))}
      >
        {reviews && (reviews[index] ? <Badge rating={reviews[index].rating} /> : <span className="badge waiting" />)}
        {moves[index].san}
      </Cell>
    )
  }

  return (
    <div className={`move-list ${plain ? 'plain' : ''}`} ref={box}>
      {rows.map(({ number, cells }) => (
        <div className="move-row" key={number}>
          {!plain && <span className="move-number">{number}.</span>}
          {cell(cells.w)}
          {cell(cells.b)}
        </div>
      ))}
    </div>
  )
}
