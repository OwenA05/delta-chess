import { useEffect, useRef } from 'react'
import Icon from './Icon.jsx'

// Comes over the board when a puzzle is over. A miss gets a smaller one, out of the way of the
// board. `change` is null when it didn't count. Clicking anywhere else hides it.
export default function PuzzleCard({ result, change, rating, streak, onNext, onBack, onHide }) {
  const card = useRef(null)
  const next = useRef(null)
  const missed = result === 'missed'

  useEffect(() => {
    next.current.focus({ preventScroll: true }) // so Enter and Space work, and it's read out
    const hide = (event) => card.current.contains(event.target) || onHide()
    document.addEventListener('pointerdown', hide)
    return () => document.removeEventListener('pointerdown', hide)
  }, [])

  return (
    <div className={`puzzle-card ${missed ? 'small' : ''}`} ref={card} role="group" aria-label="Puzzle over">
      {!missed && <svg className="card-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
      <div className="card-text" id="card-text">
        <strong>{missed ? 'Missed' : 'Solved!'}</strong>
        {change !== null && (
          <span className="card-score">
            <span className={change < 0 ? 'down' : 'up'}>{change < 0 ? '−' : '+'}{Math.abs(change)}</span>
            <span>{rating}</span>
            {streak > 0 && <span className="streak lit"><Icon name="flame" /> {streak}</span>}
          </span>
        )}
      </div>
      <div className="card-buttons">
        {onBack && <button onClick={onBack} aria-label="Last puzzle" title="Last puzzle"><Icon name="back" /></button>}
        <button className="primary" ref={next} onClick={onNext} aria-describedby="card-text">Next <Icon name="next" /></button>
      </div>
    </div>
  )
}
