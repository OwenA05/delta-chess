import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import { analyseGame, reviewMoves } from '../lib/analysis.js'
import { bookMoves, findOpening, labelBook } from '../lib/book.js'
import { ARROWS, BEST_ARROW, BOARD_LOOK, moveArrow, pickedStyles, PROMOTIONS } from '../lib/board.js'
import { readableLine } from '../lib/game.js'
import { material } from '../lib/material.js'
import { formatScore, RATINGS } from '../lib/rating.js'
import { REVIEWERS, savedReviewer, saveReviewer, useLiveReviews } from '../lib/reviewers.js'
import { playSound, useMoveSound } from '../lib/sound.js'
import Badge from './Badge.jsx'
import EvalBar from './EvalBar.jsx'
import GamePicker from './GamePicker.jsx'
import Icon from './Icon.jsx'
import MoveList from './MoveList.jsx'
import Player from './Player.jsx'
import Steps from './Steps.jsx'
import Summary from './Summary.jsx'

const REPLY_ARROW = '#e07b34' // what the other side can answer

const NOTHING_YET = []

export default function Review({ game, startFlipped = false, startPly = 0, savedLines, active, champion, onLoad, pastGames }) {
  const [reviewer, setReviewer] = useState(savedReviewer)
  // Each reviewer's lines for each position, so switching back doesn't start again.
  const [analyses, setAnalyses] = useState(() => (savedLines ? { stockfish: savedLines } : {}))
  const finished = useRef(new Set(savedLines ? ['stockfish'] : []))
  const [engineError, setEngineError] = useState(null)
  const [ply, setPly] = useState(Math.min(startPly, game.moves.length)) // how many moves have been played on the board
  const [flipped, setFlipped] = useState(startFlipped)
  const [selected, setSelected] = useState(null)
  const [promotion, setPromotion] = useState(null) // { from, to } while choosing a piece
  // Your own path away from the game: { start, moves, from }. The first `start` moves are the
  // game's, `moves` are yours, and `from` is the place in the game to go back to.
  const [path, setPath] = useState(null)

  // What's on the board and in the move list: the game, or your path.
  const shown = useMemo(
    () =>
      path
        ? {
            moves: [...game.moves.slice(0, path.start), ...path.moves],
            fens: [...game.fens.slice(0, path.start + 1), ...path.moves.map((move) => move.after)],
          }
        : game,
    [game, path],
  )
  const onPath = path !== null && ply > path.start

  useMoveSound({ game, ply, moves: shown.moves, active })

  const last = shown.moves.length
  const goTo = (target) => {
    setPly(Math.max(0, Math.min(last, target)))
    setSelected(null)
    setPromotion(null)
  }

  const weights = champion?.weights
  const ready = reviewer !== 'delta' || Boolean(weights)
  const showError = (error) => setEngineError(error.message)
  useEffect(() => {
    if (!ready || finished.current.has(reviewer)) return
    return analyseGame(
      game,
      (lines) => {
        if (lines.every(Boolean)) finished.current.add(reviewer)
        setAnalyses((all) => ({ ...all, [reviewer]: lines }))
      },
      showError,
      () => REVIEWERS[reviewer].create(weights),
    )
  }, [game, reviewer, ready])

  // Both reviewers grade your path, starting with the move on the board.
  const toGrade = (name) => {
    if (!path) return []
    const places = [...new Set([ply, ply - 1, ...shown.fens.keys()])].filter((i) => i >= path.start)
    return places.filter((i) => i > path.start || !analyses[name]?.[i]).map((i) => shown.fens[i])
  }
  const live = useLiveReviews({ stockfish: toGrade('stockfish'), delta: toGrade('delta') }, weights, showError)

  const graded = useMemo(
    () =>
      Object.fromEntries(
        Object.keys(REVIEWERS).map((name) => {
          const known = analyses[name] ?? NOTHING_YET
          const analysis = path
            ? shown.fens.map((fen, i) => (i <= path.start && known[i]) || live[name]?.[fen])
            : known
          return [name, { analysis, reviews: labelBook(shown.moves, reviewMoves(shown, analysis)) }]
        }),
      ),
    [shown, path, analyses, live],
  )
  const { analysis, reviews } = graded[reviewer]
  // The accuracy box is always about the real game.
  const gameReviews = useMemo(() => labelBook(game.moves, reviewMoves(game, analyses[reviewer] ?? NOTHING_YET)), [game, analyses, reviewer])

  // The opening's name, and where the game left the list of known openings.
  const opening = useMemo(() => findOpening(shown.moves), [shown])
  const left = shown.moves[opening.left]
  const leaving = opening.left !== null && ply === opening.left + 1
  const bookChoices = useMemo(() => (leaving ? bookMoves(left.before).map((known) => known.san) : []), [leaving, left])

  const chooseReviewer = (name) => {
    saveReviewer(name)
    setReviewer(name)
    setEngineError(null)
  }

  // Plays a move in the position after `at` moves. It starts a path of your own, unless it's
  // what was really played.
  const play = (move, at = ply) => {
    setSelected(null)
    setPromotion(null)
    if (at + 1 === ply) playSound('move-self') // it takes the place of another move
    setPly(at + 1)
    if (shown.moves[at]?.lan === move.lan) return
    const moves = [...shown.moves.slice(0, at), move]
    let start = 0
    while (start < moves.length && moves[start].lan === game.moves[start]?.lan) start++
    setPath(start === moves.length ? null : { start, moves: moves.slice(start), from: path?.from ?? ply })
  }
  const backToGame = () => {
    goTo(path.from)
    setPath(null)
  }

  const chess = useMemo(() => new Chess(shown.fens[ply]), [shown, ply])
  const canMove = (square) => chess.get(square)?.color === chess.turn()

  // Returns true if the move was played.
  const tryMove = (from, to) => {
    const options = chess.moves({ square: from, verbose: true }).filter((move) => move.to === to)
    if (!options.length) {
      // Picking up another piece, or putting this one back, isn't a mistake.
      if (from !== to && !canMove(to)) playSound('illegal')
      return false
    }
    if (options.length > 1) {
      setPromotion({ from, to })
      setSelected(null)
      return false
    }
    play(options[0])
    return true
  }
  const clickSquare = ({ square }) => {
    setPromotion(null)
    if (selected && tryMove(selected, square)) return
    setSelected(canMove(square) && square !== selected ? square : null)
  }

  const done = game.fens.filter((_, index) => analyses[reviewer]?.[index]).length
  const move = shown.moves[ply - 1]
  const review = reviews[ply - 1]
  const before = ply > 0 ? analysis[ply - 1] : null
  const bestLine = before ? readableLine(move.before, before[0].pv) : []
  const best = bestLine[0]
  const playedBest = best && best.lan === move.lan

  // What to play next. After one of your own moves, that's the other side's best answer.
  const now = analysis[ply]?.[0]
  const nextLine = now && !now.over ? readableLine(shown.fens[ply], now.pv) : []
  const reply = nextLine[0]

  const arrow = onPath ? reply : !playedBest && best
  const arrowKey = arrow ? arrow.lan : ''
  const arrows = useMemo(() => moveArrow(arrowKey, onPath ? REPLY_ARROW : BEST_ARROW), [arrowKey, onPath])

  const tint = review ? `${RATINGS[review.rating].color}99` : 'var(--last)'
  const picked = pickedStyles(chess, selected)

  const square = ({ square: name, children }) => {
    const highlighted = move && (name === move.from || name === move.to)
    return (
      <div className="square" style={{ ...(highlighted && { backgroundColor: tint }), ...picked[name] }}>
        {children}
        {review && name === move.to && <Badge rating={review.rating} className="on-board" />}
      </div>
    )
  }

  const sides = useMemo(() => {
    const board = new Chess(shown.fens[0])
    shown.moves.slice(0, ply).forEach(({ san }) => board.move(san))
    return material(board)
  }, [shown, ply])

  const player = (color, className) => {
    const { name, elo } = game[color === 'w' ? 'white' : 'black']
    return <Player name={name} note={elo && `Rated ${elo}`} color={color} side={sides[color]} className={className} />
  }

  return (
    <main className="game review" hidden={!active}>
      {player(flipped ? 'w' : 'b', 'them')}

      <div className="controls">
        <Steps ply={ply} last={last} active={active} onGo={goTo}>
          <button onClick={() => setFlipped(!flipped)} aria-label="Flip board" title="Flip board"><Icon name="flip" /></button>
        </Steps>
        <GamePicker onLoad={onLoad} pastGames={pastGames} />
      </div>

      <div className="board-row">
        <EvalBar line={now} flipped={flipped} />
        <div className="board">
          <Chessboard
            options={{
              ...BOARD_LOOK,
              id: 'review',
              position: shown.fens[ply],
              boardOrientation: flipped ? 'black' : 'white',
              canDragPiece: ({ square: from }) => canMove(from),
              onPieceDrop: ({ sourceSquare, targetSquare }) => Boolean(targetSquare) && tryMove(sourceSquare, targetSquare),
              onSquareClick: clickSquare,
              arrows,
              arrowOptions: ARROWS,
              squareRenderer: square,
            }}
          />
        </div>
      </div>

      {player(flipped ? 'b' : 'w', 'you')}

      <section className="review-side fitted">
        <div className="reviewer" role="group" aria-label="Who reviews the game">
          <span>Reviewed by</span>
          {Object.entries(REVIEWERS).map(([name, { label }]) => (
            <button key={name} aria-pressed={reviewer === name} onClick={() => chooseReviewer(name)}>{label}</button>
          ))}
        </div>
        {engineError ? (
          <p className="error" role="alert">{engineError} Reload the page to try again.</p>
        ) : (
          !path && done < game.fens.length && (
            <label className="progress">
              {REVIEWERS[reviewer].label} is checking position {done} of {game.fens.length}
              <progress value={done} max={game.fens.length} />
            </label>
          )
        )}

        {path ? (
          <div className="verdict own-path">
            <p><strong>Your own path</strong></p>
            <p className="line">Play moves for both sides. Your moves are marked in the list.</p>
            <button className="primary" onClick={backToGame}>Back to the game</button>
          </div>
        ) : (
          <Summary game={game} reviews={gameReviews} />
        )}
        <div className="opening" hidden={!opening.name}>
          <strong>{opening.name}</strong>
          {left && (
            <button onClick={() => goTo(opening.left + 1)}>
              Left book: {left.before.split(' ')[5]}.{left.color === 'b' && '..'} {left.san}
            </button>
          )}
        </div>
        <MoveList moves={shown.moves} reviews={reviews} ply={ply} onSelect={goTo} own={path?.start} />

        <div className="verdict review-text" aria-live="polite">
          {promotion ? (
            <div className="choices">
              <span>Promote to:</span>
              {Object.entries(PROMOTIONS).map(([piece, name]) => (
                <button key={piece} onClick={() => play(new Chess(shown.fens[ply]).move({ ...promotion, promotion: piece }))}>{name}</button>
              ))}
            </div>
          ) : (
            <>
              {!move && <p>Use the arrow buttons or your arrow keys to step through the game. Move any piece to try your own idea.</p>}
              {move && !review && <p>{move.san}: still checking this move…</p>}
              {review && (
                <p className="headline">
                  <Badge rating={review.rating} />
                  {review.book && review.rating !== 'book' && <Badge rating="book" />}
                  <span><strong>{move.san}</strong> {RATINGS[review.rating].text}</span>
                  <span className="score">{formatScore(now)}</span>
                </p>
              )}
              {bookChoices.length > 0 && (
                <p title="Book moves"><Badge rating="book" /> {bookChoices.slice(0, 5).join(', ')}</p>
              )}
              {onPath && (
                <p className="grades">
                  {Object.entries(REVIEWERS).map(([name, { label }]) => {
                    const grade = graded[name].reviews[ply - 1]
                    return (
                      <span key={name}>
                        {grade ? <Badge rating={grade.rating} /> : <span className="badge waiting" />} {label}{' '}
                        <span className="score">{grade ? formatScore(graded[name].analysis[ply][0]) : '…'}</span>
                      </span>
                    )
                  })}
                </p>
              )}
              {review && !playedBest && (
                <p className="best">
                  Best was <strong>{best.san}</strong> <span className="score">{formatScore(before[0])}</span>
                  <button onClick={() => play(best, ply - 1)}>Try it</button>
                </p>
              )}
              {onPath && reply && (
                <p className="best">
                  {chess.turn() === 'w' ? "White's" : "Black's"} best reply <strong>{reply.san}</strong>
                  <button onClick={() => play(reply)}>Play it</button>
                </p>
              )}
              {onPath && reply && <p className="line">Then: {nextLine.slice(1).map((m) => m.san).join(' ') || 'nothing more'}</p>}
              {review && !onPath && <p className="line">Best line: {bestLine.map((m) => m.san).join(' ')}</p>}
            </>
          )}
        </div>
      </section>
    </main>
  )
}
