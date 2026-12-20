import { useEffect, useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import { analyseGame, reviewMoves } from '../lib/analysis.js'
import { ARROWS, BOARD_LOOK } from '../lib/board.js'
import { readableLine } from '../lib/game.js'
import { material } from '../lib/material.js'
import { formatScore, RATINGS } from '../lib/rating.js'
import { useMoveSound } from '../lib/sound.js'
import AskDelta from './AskDelta.jsx'
import Badge from './Badge.jsx'
import EvalBar from './EvalBar.jsx'
import Icon from './Icon.jsx'
import LoadGame from './LoadGame.jsx'
import MoveList from './MoveList.jsx'
import Player from './Player.jsx'
import Steps from './Steps.jsx'
import Summary from './Summary.jsx'

const BEST_ARROW = '#6f9f3c'

export default function Review({ game, startFlipped = false, active, champion, onLoad, pastGames }) {
  const [analysis, setAnalysis] = useState([]) // engine lines for each position
  const [engineError, setEngineError] = useState(null)
  const [ply, setPly] = useState(0) // how many moves have been played on the board
  const [flipped, setFlipped] = useState(startFlipped)
  const [showBest, setShowBest] = useState(false)

  useMoveSound({ game, ply, moves: game.moves, active })

  const last = game.moves.length
  const goTo = (target) => {
    setPly(Math.max(0, Math.min(last, target)))
    setShowBest(false)
  }

  useEffect(
    () => analyseGame(game, setAnalysis, (error) => setEngineError(error.message)),
    [game],
  )

  const reviews = useMemo(() => reviewMoves(game, analysis), [game, analysis])

  const done = game.fens.filter((_, index) => analysis[index]).length
  const move = game.moves[ply - 1]
  const review = reviews[ply - 1]
  const before = ply > 0 ? analysis[ply - 1] : null
  const bestLine = before ? readableLine(move.before, before[0].pv) : []
  const best = bestLine[0]
  const playedBest = best && best.lan === move.lan

  // Kept stable between renders, otherwise the board redraws itself endlessly.
  const arrowKey = best && !playedBest && !showBest ? best.lan : ''
  const arrows = useMemo(
    () =>
      arrowKey
        ? [{ startSquare: arrowKey.slice(0, 2), endSquare: arrowKey.slice(2, 4), color: BEST_ARROW }]
        : [],
    [arrowKey],
  )

  const shownMove = showBest && best ? best : move
  const shownRating = showBest ? 'best' : review?.rating
  const tint = shownRating ? `${RATINGS[shownRating].color}99` : 'var(--last)'

  const square = ({ square: name, children }) => {
    const highlighted = shownMove && (name === shownMove.from || name === shownMove.to)
    return (
      <div className="square" style={highlighted ? { background: tint } : undefined}>
        {children}
        {shownRating && name === shownMove?.to && <Badge rating={shownRating} className="on-board" />}
      </div>
    )
  }

  const sides = useMemo(() => {
    const chess = new Chess(game.fens[0])
    game.moves.slice(0, ply).forEach(({ san }) => chess.move(san))
    return material(chess)
  }, [game, ply])

  const player = (color, className) => {
    const { name, elo } = game[color === 'w' ? 'white' : 'black']
    return <Player name={name} note={elo && `Rated ${elo}`} color={color} side={sides[color]} className={className} />
  }

  return (
    <main className="game" hidden={!active}>
      {player(flipped ? 'w' : 'b', 'them')}

      <div className="controls">
        <Steps ply={ply} last={last} active={active} onGo={goTo} />
        <button onClick={() => setFlipped(!flipped)}><Icon name="flip" /> Flip board</button>
        <LoadGame onLoad={onLoad} />
      </div>

      <div className="board-row">
        <EvalBar line={showBest && before ? before[0] : analysis[ply]?.[0]} flipped={flipped} />
        <div className="board">
          <Chessboard
            options={{
              ...BOARD_LOOK,
              id: 'review',
              position: showBest && best ? best.after : game.fens[ply],
              boardOrientation: flipped ? 'black' : 'white',
              allowDragging: false,
              arrows,
              arrowOptions: ARROWS,
              squareRenderer: square,
            }}
          />
        </div>
      </div>

      {player(flipped ? 'b' : 'w', 'you')}

      <section className="review-side">
        {engineError ? (
          <p className="error" role="alert">{engineError} Reload the page to try again.</p>
        ) : (
          done < game.fens.length && (
            <label className="progress">
              Checking position {done} of {game.fens.length}
              <progress value={done} max={game.fens.length} />
            </label>
          )
        )}

        <div className="verdict review-text" aria-live="polite">
          {!move && <p>Use the arrow buttons or your arrow keys to step through the game.</p>}
          {move && !review && <p>{move.san}: still checking this move…</p>}
          {review && (
            <>
              <p className="headline">
                <Badge rating={review.rating} />
                <span><strong>{move.san}</strong> {RATINGS[review.rating].text}</span>
                <span className="score">{formatScore(analysis[ply][0])}</span>
              </p>
              {!playedBest && (
                <p className="best">
                  Best was <strong>{best.san}</strong> <span className="score">{formatScore(before[0])}</span>
                  <button onClick={() => setShowBest(!showBest)}>
                    {showBest ? 'Back to the game' : 'Show on board'}
                  </button>
                </p>
              )}
              <p className="line">Best line: {bestLine.map((m) => m.san).join(' ')}</p>
            </>
          )}
          {champion && !analysis[ply]?.[0].over && <AskDelta key={ply} game={game} ply={ply} champion={champion} />}
        </div>

        <MoveList moves={game.moves} reviews={reviews} ply={ply} onSelect={goTo} />
        <Summary game={game} reviews={reviews} />
      </section>

      <div className="past">{pastGames}</div>
    </main>
  )
}
