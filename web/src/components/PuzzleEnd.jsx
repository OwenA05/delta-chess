import { useMemo, useState } from 'react'
import { explainPuzzle, lineText, waitText, whatItWins, WINS } from '../lib/puzzle.js'
import Badge from './Badge.jsx'
import Icon from './Icon.jsx'
import Steps from './Steps.jsx'

// After a puzzle: what it won, why, and the line to step through again, next to what
// happened in your game.
export default function PuzzleEnd({ active, puzzle, progress, line, end, moves, gameMoves, replay, onReplay, onNext, onReview }) {
  const { fen, rating, from: [game] } = puzzle
  const right = whatItWins(end)
  const [guess, setGuess] = useState(null)
  const asking = right && !guess
  const sentence = useMemo(() => explainPuzzle(fen, line.pv, end, line), [fen, line, end])
  const list = replay.which === 'game' && gameMoves ? gameMoves : moves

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
      {!asking && (
        <>
          <p>{sentence}</p>
          {gameMoves && (
            <div className="views">
              <button aria-pressed={replay.which === 'best'} onClick={() => onReplay('best', moves.length)}>Best line</button>
              <button aria-pressed={replay.which === 'game'} onClick={() => onReplay('game', gameMoves.length)}>Your game</button>
            </div>
          )}
          <p className="line">
            {replay.which === 'game' && <><Badge rating={rating} /> </>}
            {lineText(fen, list)}
          </p>
          <Steps ply={replay.ply} last={list.length} active={active} onGo={(ply) => onReplay(replay.which, ply)} />
          {progress?.due && <p className="line">Again in {waitText(progress.due - Date.now())}</p>}
        </>
      )}
      <div className="puzzle-buttons">
        <button className="primary" onClick={() => onNext()}>Next</button>
        <button onClick={() => onReview(game)} aria-label="See the game" title="See the game"><Icon name="review" /></button>
      </div>
    </>
  )
}
