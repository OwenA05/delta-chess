import { useMemo, useState } from 'react'
import { explainMistake, explainPuzzle, waitText, whatItWins, WINS } from '../lib/puzzle.js'
import Badge from './Badge.jsx'

// After a puzzle: what it won, why, and a choice of which line to look back at: the best one,
// or what happened in your game. If you played the other side, it's your move or the better one.
// `start` is how many points that side was ahead by before your move. `ask` lets you guess what it won first.
export default function PuzzleEnd({ puzzle, progress, line, end, start, which, hasOther, ask = true, onWhich }) {
  const { fen, rating, why, san } = puzzle
  const right = ask ? whatItWins(end) : null
  const [guess, setGuess] = useState(null)
  const sentence = useMemo(() => (why ? explainMistake(san, fen, line.pv, end, start) : explainPuzzle(fen, line.pv, end, line)), [fen, line, end])

  return (
    <>
      {right && (
        <>
          <p className="ask">What did it win?</p>
          <div className="wins">
            {Object.entries(WINS).map(([key, name]) => (
              <button
                key={key}
                className={guess && key === right ? 'right' : guess === key ? 'wrong' : undefined}
                aria-pressed={guess === key}
                onClick={() => guess || setGuess(key)}
              >
                {name}
              </button>
            ))}
          </div>
        </>
      )}
      {(!right || guess) && (
        <>
          <p>{sentence}</p>
          {hasOther && (
            <div className="views">
              <button aria-pressed={which === 'best'} onClick={() => onWhich('best')}><Badge rating={why ? rating : 'best'} /> {why ? 'Your move' : 'Best line'}</button>
              <button aria-pressed={which === 'other'} onClick={() => onWhich('other')}><Badge rating={why ? 'best' : rating} /> {why ? 'Better move' : 'Your game'}</button>
            </div>
          )}
          {progress?.due && <p className="line">Again in {waitText(progress.due - Date.now())}</p>}
        </>
      )}
    </>
  )
}
