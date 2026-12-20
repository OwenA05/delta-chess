import { useEffect, useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import { ARROWS, BEST_ARROW, BOARD_LOOK, moveArrow, pickedStyles, PROMOTIONS } from '../lib/board.js'
import { nextPuzzle, puzzleState } from '../lib/coach.js'
import { readableLine } from '../lib/game.js'
import { playSound, soundOf } from '../lib/sound.js'
import Badge from './Badge.jsx'
import Icon from './Icon.jsx'

function waitText(ms) {
  const minutes = Math.max(1, Math.ceil(ms / 60_000))
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'}`
  const days = Math.round(hours / 24)
  return `${days} ${days === 1 ? 'day' : 'days'}`
}

// Gives you your own mistakes again, as puzzles with one right answer.
export default function Puzzles({ active, puzzles, progress, grading, practice, onAll, onAnswer, onReview }) {
  const [puzzle, setPuzzle] = useState(() => nextPuzzle(puzzles, progress))
  const [tries, setTries] = useState(0) // how many puzzles have been shown, so a repeat starts afresh

  const next = (options) => {
    setPuzzle(nextPuzzle(puzzles, progress, { not: puzzle?.id, ...options }))
    setTries(tries + 1)
  }
  // Grading can find new puzzles, and waiting ones can come due, while there's nothing to show.
  useEffect(() => {
    if (puzzle) return
    const look = () => setPuzzle(nextPuzzle(puzzles, progress))
    look()
    const timer = setInterval(look, 20_000)
    return () => clearInterval(timer)
  }, [puzzle, puzzles, progress])

  const waiting = puzzles.filter(({ id }) => puzzleState(progress[id]) === 'again').map(({ id }) => progress[id].due)

  return (
    <section>
      {practice && (
        <div className="puzzle-head">
          <h2>{practice.title}</h2>
          <button onClick={onAll}>All puzzles</button>
        </div>
      )}
      {puzzle ? (
        <Puzzle key={`${puzzle.id} ${tries}`} active={active} puzzle={puzzle} progress={progress[puzzle.id]} onAnswer={onAnswer} onNext={next} onReview={onReview} />
      ) : (
        <div className="verdict puzzle-empty">
          {waiting.length > 0 ? (
            <>
              <p>Next puzzle in {waitText(Math.min(...waiting) - Date.now())}</p>
              <button onClick={() => next({ early: true, not: undefined })}>Practice now</button>
            </>
          ) : (
            <p>{puzzles.length ? 'All solved!' : grading ? 'Looking for puzzles…' : 'No puzzles yet'}</p>
          )}
        </div>
      )}
    </section>
  )
}

function Puzzle({ active, puzzle, progress, onAnswer, onNext, onReview }) {
  const { fen, best, from, rating, previous, puzzle: { line } } = puzzle
  const color = fen.split(' ')[1]
  const chess = useMemo(() => new Chess(fen), [fen])
  const [selected, setSelected] = useState(null)
  const [promotion, setPromotion] = useState(null) // { from, to } while choosing a piece
  const [wrong, setWrong] = useState(null) // the last move that wasn't right
  const [missed, setMissed] = useState(false)
  const [done, setDone] = useState(null) // 'solved' or 'shown'

  const [answer] = useMemo(() => readableLine(fen, line, 1), [fen, line])
  const miss = () => {
    if (!missed) onAnswer(puzzle.id, false)
    setMissed(true)
  }

  const play = (move) => {
    setSelected(null)
    setPromotion(null)
    if (move.lan === best.lan) {
      if (!missed) onAnswer(puzzle.id, true)
      setWrong(null)
      setDone('solved')
      playSound(soundOf(move))
    } else {
      miss()
      setWrong(move)
      playSound('illegal')
    }
  }
  const canMove = (square) => !done && chess.get(square)?.color === color
  const tryMove = (start, to) => {
    if (done) return false
    const options = chess.moves({ square: start, verbose: true }).filter((move) => move.to === to)
    if (options.length > 1) {
      setPromotion({ from: start, to })
      setSelected(null)
    } else if (options.length) {
      play(options[0])
      return options[0].lan === best.lan
    }
    return false
  }
  const clickSquare = ({ square }) => {
    setPromotion(null)
    const legal = selected && chess.moves({ square: selected, verbose: true }).some((move) => move.to === square)
    if (legal) return void tryMove(selected, square)
    setSelected(canMove(square) && square !== selected ? square : null)
  }

  const arrows = useMemo(() => moveArrow(done === 'shown' ? best.lan : '', BEST_ARROW), [done, best.lan])
  const last = done === 'solved' ? best.lan : previous
  const marks = last ? [last.slice(0, 2), last.slice(2, 4)] : []
  const styles = {
    ...Object.fromEntries(marks.map((name) => [name, { backgroundColor: done === 'solved' ? '#6f9f3c99' : 'var(--last)' }])),
    ...pickedStyles(chess, done ? null : selected),
  }
  const [game] = from

  return (
    <div className="puzzle">
      <div className="board">
        <Chessboard
          options={{
            ...BOARD_LOOK,
            id: 'puzzle',
            position: done === 'solved' ? answer.after : fen,
            boardOrientation: color === 'w' ? 'white' : 'black',
            canDragPiece: ({ square }) => canMove(square),
            onPieceDrop: ({ sourceSquare, targetSquare }) => Boolean(targetSquare) && tryMove(sourceSquare, targetSquare),
            onSquareClick: clickSquare,
            squareStyles: styles,
            arrows,
            arrowOptions: ARROWS,
          }}
        />
      </div>
      <div className="verdict puzzle-text" aria-live="polite">
        {!done && <p className="ask">{color === 'w' ? 'White' : 'Black'} to move</p>}
        {promotion && (
          <div className="choices">
            <span>Promote to:</span>
            {Object.entries(PROMOTIONS).map(([piece, name]) => (
              <button key={piece} onClick={() => play(new Chess(fen).move({ ...promotion, promotion: piece }))}>{name}</button>
            ))}
          </div>
        )}
        {wrong && !done && <p className="error">Not {wrong.san}. Try again.</p>}
        {done && (
          <>
            <p className="ask"><Badge rating="best" /> <strong>{best.san}</strong></p>
            <p title="Your move in the game"><Badge rating={rating} /> {game.san}</p>
            {progress?.due && <p className="line">Again in {waitText(progress.due - Date.now())}</p>}
          </>
        )}
        <div className="puzzle-buttons">
          {done ? (
            <>
              <button className="primary" autoFocus={active} onClick={() => onNext()}>Next</button>
              <button onClick={() => onReview(game)} aria-label="See the game" title="See the game"><Icon name="review" /></button>
            </>
          ) : (
            <button onClick={() => { miss(); setWrong(null); setPromotion(null); setSelected(null); setDone('shown') }}>Show answer</button>
          )}
        </div>
      </div>
    </div>
  )
}
