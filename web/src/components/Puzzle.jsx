import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import { ARROWS, BEST_ARROW, BOARD_LOOK, moveArrow, pickedStyles } from '../lib/board.js'
import { Engine } from '../lib/engine.js'
import { readableLine, readGame } from '../lib/game.js'
import { material } from '../lib/material.js'
import { useYourName } from '../lib/me.js'
import { CHECK_DEPTH, chanceFor, GIVE_AWAY, puzzleEnd, scoreFor, settledGain } from '../lib/puzzle.js'
import { RATINGS } from '../lib/rating.js'
import { playSound, soundOf } from '../lib/sound.js'
import { balance } from '../lib/tactics.js'
import Badge from './Badge.jsx'
import EvalBar from './EvalBar.jsx'
import Icon from './Icon.jsx'
import MoveList from './MoveList.jsx'
import { Piece } from './pieces.jsx'
import Player from './Player.jsx'
import Promotion from './Promotion.jsx'
import PuzzleEnd from './PuzzleEnd.jsx'
import Steps from './Steps.jsx'

const START_MS = 500 // how long you see the board before the other side's last move is played
const CHEER_MS = 180 // lets the sound of the last move finish first
const CARD_MS = 350 // how long you see the last move before the card covers it
const REPLY_MS = 600 // how long the other side waits before replying

// One puzzle. You find your moves, and the other side's replies are played for you, until
// whatever the first move wins has been won. `children` goes above the text.
//
// A puzzle from your own games has `from`. With `why` too, you play the other side, and punish the
// move you made. An endless one has a fixed answer with a `history` and
// a `finalFen` instead (see endless.js), and too many hints make it a miss. `onMiss` is called as
// soon as it's missed.
//
// `card(result, hide)` makes something to put over the board at the end. `lookBack` starts at the
// end, for a puzzle you've already done. `onBack` and `onAgain` get a button if they're given.
export default function Puzzle({ active, puzzle, progress, onAnswer = () => {}, onMiss = () => {}, onFinish, onNext, onBack, onAgain, onReview, card, lookBack = false, children }) {
  const yourName = useYourName()
  const { fen, finalFen, why } = puzzle
  const game = puzzle.from?.[0]
  const color = fen.split(' ')[1]
  const other = color === 'w' ? 'b' : 'w'
  // The moves that led here. The last one is played for you when the puzzle opens.
  const history = useMemo(() => puzzle.history ?? readGame(game.record.pgn).moves.slice(0, game.ply + (why ? 1 : 0)), [puzzle])
  const previous = history.at(-1)
  // Counted from before your mistake, so what it took itself isn't forgotten.
  const start = useMemo(() => balance(why ? game.fen : fen, color), [puzzle])
  const [opening, setOpening] = useState(Boolean(previous) && !lookBack)
  const [line, setLine] = useState(puzzle.puzzle) // Stockfish's line and score, which changes if you find another way
  const [end, setEnd] = useState(() => (finalFen ? { plies: puzzle.puzzle.pv.length, mate: Boolean(puzzle.puzzle.mate), gain: 0 } : puzzleEnd(fen, puzzle.puzzle.pv, 0, start)))
  const [scoring, setScoring] = useState(Boolean(finalFen) && !end.mate) // Stockfish is working out what it won
  const [played, setPlayed] = useState(lookBack ? end.plies : 0) // how many moves of the line are on the board
  const [result, setResult] = useState('solved') // or 'hinted', or 'missed', which stays
  const [cheer, setCheer] = useState('') // 'won', or 'won big' for several in a row
  const [carded, setCarded] = useState(false) // the card is showing
  const [trying, setTrying] = useState(null) // a move being checked
  const [wrong, setWrong] = useState(null) // the last move that wasn't right
  const [hint, setHint] = useState(0) // 1 marks the piece to move, 2 also shows where it goes
  const [hints, setHints] = useState(0) // how many you've used in this puzzle
  const [selected, setSelected] = useState(null)
  const [promotion, setPromotion] = useState(null) // { from, to } while choosing a piece
  const [replay, setReplay] = useState({ which: 'best', ply: null }) // what the board shows once it's over

  const boardId = useId()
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

  // Looked at while you think, so it's ready when you finish.
  useEffect(() => {
    if (!scoring) return
    const look = async () => {
      const helper = new Engine()
      engine.current = helper
      await helper.start()
      const [best] = await helper.analyse(finalFen, CHECK_DEPTH)
      if (!alive.current || !best) return
      const { pv, ...score } = best
      setLine((now) => (now === puzzle.puzzle ? { ...now, ...score } : now))
      setEnd((now) => (now.mate ? now : { ...now, gain: settledGain(fen, finalFen, pv) }))
    }
    look().catch(() => {}).finally(() => alive.current && setScoring(false))
  }, [])

  const moves = useMemo(() => readableLine(fen, line.pv, end.plies), [fen, line.pv, end.plies])
  const done = played >= end.plies
  const yourTurn = !opening && !done && played % 2 === 0 && !trying
  const now = played ? moves[played - 1].after : fen
  const chess = useMemo(() => new Chess(now), [now])

  // The other line to look at when it's over: what happened after the move you played in your
  // game, or the better move if you've just seen why yours was bad.
  const otherLine = useMemo(() => {
    if (!game) return null
    const { lan, ply, record } = game
    if (why) {
      const better = record?.lines?.[ply]?.[0]
      if (!better?.pv?.length) return null
      return { score: better, fen: game.fen, history: history.slice(0, -1), moves: readableLine(game.fen, better.pv, puzzleEnd(game.fen, better.pv).plies) }
    }
    const after = record?.lines?.[ply + 1]?.[0]
    if (!after?.pv?.length) return null
    const [yours] = readableLine(fen, [lan], 1)
    return { score: after, fen, history, moves: readableLine(fen, [lan, ...after.pv], 1 + puzzleEnd(yours.after, after.pv).plies) }
  }, [fen, game])

  // A hint brings the puzzle back later, like a miss, but it isn't one.
  const miss = (how = 'missed') => {
    if (!missed.current) onAnswer(puzzle.id, false)
    missed.current = true
    if (result === 'missed') return
    setResult(how)
    if (how === 'missed') onMiss()
  }
  const askHint = () => {
    // Each of your moves has two hints. In an endless puzzle, using more than half is a miss.
    miss(finalFen && hints + 1 > Math.ceil(end.plies / 2) ? 'missed' : 'hinted')
    setHints(hints + 1)
    setHint(Math.min(2, hint + 1))
  }
  useEffect(() => {
    if (!done || lookBack) return
    if (card) setTimeout(() => alive.current && setCarded(true), CARD_MS)
    if (!missed.current) onAnswer(puzzle.id, true)
    const big = onFinish(result)
    if (result === 'missed') return
    setCheer(big ? 'won big' : 'won')
    setTimeout(() => playSound(big ? 'streak' : 'solved'), CHEER_MS)
  }, [done])

  // Enter and Space go on to the next one, unless they're meant for a button.
  useEffect(() => {
    if (!done || !active || !card) return
    const press = (event) => {
      if ((event.key !== 'Enter' && event.key !== ' ') || event.repeat) return
      if (event.target.closest('button, input, select, a, dialog') || document.querySelector('dialog[open]')) return
      event.preventDefault()
      onNext()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [done, active, onNext])

  useEffect(() => {
    if (!opening || !active) return
    const timer = setTimeout(() => {
      playSound(soundOf(previous, color))
      setOpening(false)
    }, START_MS)
    return () => clearTimeout(timer)
  }, [opening, active])

  // The other side's replies.
  useEffect(() => {
    if (done || played % 2 === 0) return
    const timer = setTimeout(() => {
      playSound(soundOf(moves[played], color))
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
    // Every other move is worse in an endless puzzle, except another way to give mate.
    const mates = Boolean(finalFen) && move.san.endsWith('#')
    if (!found && mates) found = { pv: [...line.pv.slice(0, played), move.lan], mate: color === 'w' ? 1 : -1 }
    if (!found && !finalFen && played > 0) {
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
      setEnd(mates ? { plies: played + 1, mate: true, gain: 0 } : puzzleEnd(fen, found.pv, played + 1, start))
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
  const lookingBack = replay.which === 'other' ? otherLine : null
  const base = lookingBack ?? { fen, history }
  const shownMoves = lookingBack?.moves ?? moves
  const scored = line.cp !== undefined || line.mate !== undefined
  const score = done ? (lookingBack?.score ?? (scored ? line : null)) : null
  const ply = replay.ply ?? shownMoves.length
  const onBoard = opening ? [] : done ? shownMoves.slice(0, ply) : [...moves.slice(0, played), ...(trying ? [trying] : [])]
  const position = opening ? previous.before : (onBoard.at(-1)?.after ?? base.fen)
  const last = opening ? history.at(-2)?.lan : (onBoard.at(-1) ?? base.history.at(-1))?.lan
  const sides = material(new Chess(position), opening ? history.slice(0, -1) : [...base.history, ...onBoard])

  const listed = done ? shownMoves : onBoard
  const theirs = onBoard.at(-1) ?? previous

  const next = yourTurn ? line.pv[played] : ''
  const arrows = useMemo(() => moveArrow(hint >= 2 ? next : '', BEST_ARROW), [hint, next])
  const yourMistake = why && !opening && !lookingBack && !onBoard.length
  const tint = { backgroundColor: yourMistake ? `${RATINGS[puzzle.rating].color}99` : 'var(--last)' }
  const styles = {
    ...(last ? { [last.slice(0, 2)]: tint, [last.slice(2, 4)]: tint } : {}),
    ...(hint && next ? { [next.slice(0, 2)]: { boxShadow: 'inset 0 0 0 5px var(--mark)' } } : {}),
    ...pickedStyles(chess, yourTurn ? selected : null),
  }

  const bar = (side, name) => <Player name={name} color={side} side={sides[side]} turn={!done && position.split(' ')[1] === side} />

  return (
    <div className="puzzle">
      <div className="puzzle-board">
        {bar(other, why ? yourName : 'Opponent')}
        <div className="puzzle-row">
          <EvalBar line={score} flipped={color === 'b'} score={score && scoreFor(color, score)} />
          <div className={`board ${cheer}`}>
            <Chessboard
              options={{
                ...BOARD_LOOK,
                id: boardId,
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
            {carded && card(result, () => setCarded(false))}
          </div>
        </div>
        {bar(color, why ? 'Opponent' : yourName)}
      </div>
      <div className="puzzle-side">
        {children}
        <div className={`verdict puzzle-text ${done ? 'over' : ''}`} aria-live="polite">
          {/* Whose move it is, and then the piece that solves it */}
          <Piece type={done ? moves[0].piece : 'k'} color={color} />
          {done && scoring ? null : done ? (
            <PuzzleEnd
              puzzle={puzzle}
              progress={progress}
              line={line}
              end={end}
              start={start}
              which={replay.which}
              hasOther={Boolean(otherLine)}
              ask={!finalFen}
              onWhich={(which) => setReplay({ which, ply: null })}
            />
          ) : (
            <>
              {why ? (
                <>
                  <p className="ask"><Badge rating={puzzle.rating} /> Why was {puzzle.san} bad?</p>
                  <p className="line">Play as {color === 'w' ? 'White' : 'Black'}</p>
                </>
              ) : (
                <p className="ask">{color === 'w' ? 'White' : 'Black'} to move</p>
              )}
              {!why && yourTurn && theirs && <span className="unseen">They played {theirs.san}</span>}
              {promotion && (
                <Promotion color={color} onPick={(piece) => play(new Chess(now).move({ ...promotion, promotion: piece }))} />
              )}
              {trying && <p className="line">Checking {trying.san}…</p>}
              {wrong && <p className="error">Not {wrong.san}. Try again.</p>}
            </>
          )}
        </div>
        {listed.length > 0 && (
          <MoveList
            plain
            moves={listed}
            ply={done ? ply : listed.length}
            onSelect={done ? (at) => setReplay({ which: replay.which, ply: at }) : undefined}
          />
        )}
        {done && <Steps ply={ply} last={shownMoves.length} active={active} onGo={(at) => setReplay({ which: replay.which, ply: at })} />}
        <div className="puzzle-buttons">
          {onBack && <button onClick={onBack}><Icon name="back" size={34} /> Back</button>}
          {done ? (
            <>
              {onAgain && <button onClick={onAgain}><Icon name="again" size={34} /> Try again</button>}
              {game && <button onClick={() => onReview(game)}><Icon name="review" size={34} /> See the game</button>}
              <button className="primary" onClick={() => onNext()}><Icon name="next" size={34} /> Next</button>
            </>
          ) : (
            <>
              <button onClick={askHint} disabled={!yourTurn || hint >= 2}><Icon name="hint" size={34} /> Hint</button>
              <button onClick={() => { miss(); setOpening(false); setPromotion(null); setSelected(null); setPlayed(end.plies) }} disabled={Boolean(trying)}><Icon name="peek" size={34} /> Show answer</button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
