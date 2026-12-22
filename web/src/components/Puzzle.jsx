import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import { ARROWS, BEST_ARROW, BOARD_LOOK, moveArrow, pickedStyles, PROMOTIONS } from '../lib/board.js'
import { Engine } from '../lib/engine.js'
import { readableLine } from '../lib/game.js'
import { CHECK_DEPTH, chanceFor, GIVE_AWAY, lineText, puzzleEnd } from '../lib/puzzle.js'
import { playSound, soundOf } from '../lib/sound.js'
import PuzzleEnd from './PuzzleEnd.jsx'

const REPLY_MS = 600 // how long the other side waits before replying

// One puzzle. You find your moves, and the other side's replies are played for you, until
// whatever the first move wins has been won.
export default function Puzzle({ active, puzzle, progress, onAnswer, onNext, onReview }) {
  const { fen, previous } = puzzle
  const color = fen.split(' ')[1]
  const [line, setLine] = useState(puzzle.puzzle) // Stockfish's line and score, which changes if you find another way
  const [end, setEnd] = useState(() => puzzleEnd(fen, puzzle.puzzle.pv))
  const [played, setPlayed] = useState(0) // how many moves of the line are on the board
  const [shown, setShown] = useState(false)
  const [trying, setTrying] = useState(null) // a move being checked
  const [wrong, setWrong] = useState(null) // the last move that wasn't right
  const [hint, setHint] = useState(0) // 1 marks the piece to move, 2 also shows where it goes
  const [selected, setSelected] = useState(null)
  const [promotion, setPromotion] = useState(null) // { from, to } while choosing a piece
  const [replay, setReplay] = useState({ which: 'best', ply: null }) // what the board shows once it's over

  const missed = useRef(false)
  const engine = useRef(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      engine.current?.stop()
    }
  }, [])

  const moves = useMemo(() => readableLine(fen, line.pv, end.plies), [fen, line.pv, end.plies])
  const done = played >= end.plies
  const yourTurn = !done && played % 2 === 0 && !trying
  const now = played ? moves[played - 1].after : fen
  const chess = useMemo(() => new Chess(now), [now])

  // What happened after the move you played in your game, for comparing.
  const gameMoves = useMemo(() => {
    const [{ lan, ply, record }] = puzzle.from
    const after = record?.lines?.[ply + 1]?.[0]
    if (!after?.pv?.length) return null
    const [yours] = readableLine(fen, [lan], 1)
    return readableLine(fen, [lan, ...after.pv], 1 + puzzleEnd(yours.after, after.pv).plies)
  }, [fen, puzzle.from])

  const miss = () => {
    if (!missed.current) onAnswer(puzzle.id, false)
    missed.current = true
  }
  useEffect(() => {
    if (done && !shown && !missed.current) onAnswer(puzzle.id, true)
  }, [done])

  // The other side's replies.
  useEffect(() => {
    if (done || played % 2 === 0) return
    const timer = setTimeout(() => {
      playSound(soundOf(moves[played]))
      setPlayed(played + 1)
    }, REPLY_MS)
    return () => clearTimeout(timer)
  }, [played, done, moves])

  // Another move counts if Stockfish thinks it wins about as much as the one in the line.
  // Returns its line, or null.
  const judge = async (mine, theirs) => {
    if (!engine.current) {
      engine.current = new Engine()
      await engine.current.start()
    }
    const lines = await engine.current.analyse(now, CHECK_DEPTH, [mine, theirs])
    const ours = lines.find((found) => found?.pv[0] === mine)
    const best = lines.find((found) => found?.pv[0] === theirs) ?? line
    return ours && chanceFor(color, ours) >= chanceFor(color, best) - GIVE_AWAY ? ours : null
  }

  const play = async (move) => {
    setSelected(null)
    setPromotion(null)
    setWrong(null)
    let found = move.lan === line.pv[played] ? line : null
    if (!found && played > 0) {
      setTrying(move)
      const ours = await judge(move.lan, line.pv[played]).catch(() => null)
      if (!alive.current) return
      setTrying(null)
      if (ours) found = { ...ours, pv: [...line.pv.slice(0, played), ...ours.pv] }
    }
    if (!found) {
      miss()
      setWrong(move)
      playSound('illegal')
      return
    }
    playSound(soundOf(move))
    if (found !== line) {
      setLine(found)
      setEnd(puzzleEnd(fen, found.pv, played + 1))
    }
    setHint(0)
    setPlayed(played + 1)
  }

  const canMove = (square) => yourTurn && chess.get(square)?.color === color
  const tryMove = (start, to) => {
    if (!yourTurn) return false
    const options = chess.moves({ square: start, verbose: true }).filter((move) => move.to === to)
    if (options.length > 1) {
      setPromotion({ from: start, to })
      setSelected(null)
    } else if (options.length) {
      play(options[0])
      return true
    }
    return false
  }
  const clickSquare = ({ square }) => {
    setPromotion(null)
    const legal = selected && chess.moves({ square: selected, verbose: true }).some((move) => move.to === square)
    if (legal) return void tryMove(selected, square)
    setSelected(canMove(square) && square !== selected ? square : null)
  }

  // Once it's over, the board shows one of the two lines, at any point.
  const shownMoves = replay.which === 'game' && gameMoves ? gameMoves : moves
  const ply = replay.ply ?? shownMoves.length
  const position = done ? (ply ? shownMoves[ply - 1].after : fen) : (trying?.after ?? now)
  const last = done ? shownMoves[ply - 1]?.lan : (trying?.lan ?? moves[played - 1]?.lan ?? previous)

  const next = yourTurn ? line.pv[played] : ''
  const arrows = useMemo(() => moveArrow(hint >= 2 ? next : '', BEST_ARROW), [hint, next])
  const styles = {
    ...(last ? { [last.slice(0, 2)]: { backgroundColor: 'var(--last)' }, [last.slice(2, 4)]: { backgroundColor: 'var(--last)' } } : {}),
    ...(hint && next ? { [next.slice(0, 2)]: { boxShadow: 'inset 0 0 0 5px var(--mark)' } } : {}),
    ...pickedStyles(chess, yourTurn ? selected : null),
  }

  return (
    <div className="puzzle">
      <div className="board">
        <Chessboard
          options={{
            ...BOARD_LOOK,
            id: 'puzzle',
            position,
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
        {done ? (
          <PuzzleEnd
            active={active}
            puzzle={puzzle}
            progress={progress}
            line={line}
            end={end}
            moves={moves}
            gameMoves={gameMoves}
            replay={{ which: replay.which, ply }}
            onReplay={(which, at) => setReplay({ which, ply: at })}
            onNext={onNext}
            onReview={onReview}
          />
        ) : (
          <>
            <p className="ask">{color === 'w' ? 'White' : 'Black'} to move</p>
            {played > 0 && <p className="line">{lineText(fen, moves.slice(0, played))}</p>}
            {promotion && (
              <div className="choices">
                <span>Promote to:</span>
                {Object.entries(PROMOTIONS).map(([piece, name]) => (
                  <button key={piece} onClick={() => play(new Chess(now).move({ ...promotion, promotion: piece }))}>{name}</button>
                ))}
              </div>
            )}
            {trying && <p className="line">Checking {trying.san}…</p>}
            {wrong && <p className="error">Not {wrong.san}. Try again.</p>}
            <div className="puzzle-buttons">
              <button onClick={() => { miss(); setHint(Math.min(2, hint + 1)) }} disabled={!yourTurn || hint >= 2}>Hint</button>
              <button onClick={() => { miss(); setShown(true); setPromotion(null); setSelected(null); setPlayed(end.plies) }} disabled={Boolean(trying)}>Show answer</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
