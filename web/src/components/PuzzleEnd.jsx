import { useMemo, useState } from 'react'
import { explainPuzzle, waitText, whatItWins, WINS } from '../lib/puzzle.js'
import Badge from './Badge.jsx'

// After a puzzle: what it won, why, and a choice of which line to look back at: the best one,
// or what happened in your game. `ask` lets you guess what it won first.
export default function PuzzleEnd({ puzzle, progress, line, end, which, hasGame, ask = true, onWhich }) {
  const { fen, rating } = puzzle
  const right = ask ? whatItWins(end) : null
  const [guess, setGuess] = useState(null)
  const sentence = useMemo(() => explainPuzzle(fen, line.pv, end, line), [fen, line, end])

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
          {hasGame && (
            <div className="views">
              <button aria-pressed={which === 'best'} onClick={() => onWhich('best')}><Badge rating="best" /> Best line</button>
              <button aria-pressed={which === 'game'} onClick={() => onWhich('game')}><Badge rating={rating} /> Your game</button>
            </div>
          )}
          {progress?.due && <p className="line">Again in {waitText(progress.due - Date.now())}</p>}
        </>
      )}
    </>
  )
}
