import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import { CURRENT_NAME, OPPONENTS } from '../../scripts/opponents/index.js'
import { ARROWS, BEST_ARROW, BOARD_LOOK, moveArrow, pickedStyles, PROMOTIONS } from '../lib/board.js'
import { THINK_MS } from '../lib/version.js'
import { readableLine } from '../lib/game.js'
import { useYourName } from '../lib/me.js'
import { material } from '../lib/material.js'
import { recall } from '../lib/notebook.js'
import { formatScore, winChance } from '../lib/rating.js'
import { buildRecord, findEnding } from '../lib/record.js'
import { useLiveReviews } from '../lib/reviewers.js'
import { playSound, useMoveSound } from '../lib/sound.js'
import { createThinker } from '../lib/thinker.js'
import { FULL_LEVEL, ratingOf } from '../lib/strength.js'
import { describeThought, hasScore, scoreLine, thoughtScore } from '../lib/thoughts.js'
import Icon from './Icon.jsx'
import Logo from './Logo.jsx'
import MoveList from './MoveList.jsx'
import Player from './Player.jsx'
import Steps from './Steps.jsx'

const REMEMBER_MS = 500 // a short pause before playing a remembered move
const PIECE_NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const TIMES = { 100: 'Very fast (0.1 seconds)', 300: 'Fast (0.3 seconds)', [THINK_MS]: 'Normal (1 second)', 3000: 'Slow (3 seconds)', 10_000: 'Very slow (10 seconds)' }

const CHAMPION = 'champion'
const savedLevel = () => Number(localStorage.getItem('level')) || FULL_LEVEL
const newGame = (playerColor, champion, opponent, level) => ({
  started: new Date(),
  champion, // the Delta playing this game, even if a new champion is crowned meanwhile
  opponent, // CHAMPION, or the name of an older Delta
  level, // only the champion has levels
  playerColor,
  moves: [],
  thoughts: {}, // what Delta thought about each of its moves, by place in `moves`
  remembered: 0, // how many of Delta's moves came from its notebook
  resigned: false,
})

export default function Play({ active, archive, champion, onReview }) {
  const yourName = useYourName()
  const [game, setGame] = useState(() => newGame('w', champion, CHAMPION, savedLevel()))
  const [opponent, setOpponent] = useState(CHAMPION) // who to play next
  const [lookingAt, setLookingAt] = useState(null) // how many moves to show, or null for all
  const [selected, setSelected] = useState(null)
  const [promotion, setPromotion] = useState(null) // { from, to } while choosing a piece
  const [level, setLevel] = useState(savedLevel) // the same
  const [thinkMs, setThinkMs] = useState(THINK_MS)
  const [showThoughts, setShowThoughts] = useState(() => localStorage.getItem('thoughts') !== 'off')
  const [showHint, setShowHint] = useState(() => localStorage.getItem('hint') === 'on')
  const [hintError, setHintError] = useState(false)
  const [brainError, setBrainError] = useState(false)

  // Replaying the moves keeps the history that the repetition rule needs.
  const chess = useMemo(() => {
    const board = new Chess()
    game.moves.forEach((move) => board.move(move))
    return board
  }, [game.moves])

  const ending = findEnding(chess, game.resigned ? game.playerColor : null)
  const over = Boolean(ending)
  const yourTurn = !over && chess.turn() === game.playerColor

  const start = (color, rival = opponent, strength = level) => {
    setGame(newGame(color, champion, rival, strength))
    setBrainError(false)
    setLookingAt(null)
    setSelected(null)
    setPromotion(null)
  }
  const startNow = (color) => {
    start(color)
    playSound('game-start')
  }
  const play = (move) => {
    setGame((current) => ({ ...current, moves: [...current.moves, move.san] }))
    setLookingAt(null)
    setSelected(null)
    setPromotion(null)
  }

  // One thinker for the whole game, so Delta remembers what it has worked out.
  const thinker = useRef(null)
  useEffect(() => {
    if (over) return
    thinker.current = createThinker()
    return () => thinker.current.stop()
  }, [over, game.started])

  // Delta uses your turn to think ahead.
  const older = OPPONENTS[game.opponent] // undefined for the champion
  const weak = !older && game.level < FULL_LEVEL
  const instant = weak || Boolean(older?.instant) // thinking time makes no difference
  const underway = game.moves.length > 0
  useEffect(() => {
    if (active && underway && yourTurn && !older && !weak) thinker.current.thinkAhead(game.moves, { weights: game.champion.weights })
  }, [active, underway, chess, yourTurn])

  useEffect(() => {
    if (over || yourTurn) return
    let waiting = true // false once this answer is no longer wanted
    let timer = null
    const think = () => {
      const pause = new Promise((resolve) => setTimeout(resolve, instant ? REMEMBER_MS : 0))
      const choice = thinker.current.choose(game.moves, {
        thinkMs,
        weights: game.champion.weights,
        opponent: older && game.opponent,
        level: weak ? game.level : undefined,
      })
      Promise.all([choice, pause]).then(
        ([thought]) => {
          if (!waiting) return
          play(chess.move(thought))
          setGame((current) => ({ ...current, thoughts: { ...current.thoughts, [game.moves.length]: thought } }))
        },
        () => waiting && setBrainError(true),
      )
    }
    // The notebook is full of Stockfish's best moves, so it's only for Delta at its best.
    if (older || weak) think()
    else {
      archive.lookUp(chess.fen()).then((good) => {
        if (!waiting) return
        const known = recall(good, chess)
        if (!known) return think()
        timer = setTimeout(() => {
          play(known)
          setGame((current) => ({ ...current, remembered: current.remembered + 1 }))
        }, REMEMBER_MS)
      })
    }
    return () => {
      waiting = false
      clearTimeout(timer)
    }
  }, [chess, over, yourTurn, game.started])

  useEffect(() => {
    if (!over) return
    const { started, champion: delta, opponent: rival, playerColor, remembered, moves } = game
    const deltaColor = playerColor === 'w' ? 'b' : 'w'
    archive.add(buildRecord({ started, deltaVersion: older ? rival : delta.version, level: weak ? game.level : null, deltaColor, remembered, moves, ending }))
    if (active) playSound('game-end')
  }, [over, game.started])

  // Returns true if the move was played.
  const tryMove = (from, to) => {
    if (!yourTurn || !latest) return false
    const options = chess.moves({ square: from, verbose: true }).filter((move) => move.to === to)
    if (!options.length) {
      // Picking up another piece, or putting this one back, isn't a mistake.
      if (from !== to && !isYours(to)) playSound('illegal')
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

  const isYours = (square) => chess.get(square)?.color === game.playerColor
  const clickSquare = ({ square }) => {
    if (!yourTurn || !latest) return
    setPromotion(null)
    if (selected && tryMove(selected, square)) return
    setSelected(isYours(square) && square !== selected ? square : null)
  }

  // The board can show an earlier position. Then nobody can move until it's back at the latest.
  const ply = Math.min(lookingAt ?? game.moves.length, game.moves.length)
  const latest = ply === game.moves.length
  const shown = useMemo(() => {
    if (latest) return chess
    const board = new Chess()
    game.moves.slice(0, ply).forEach((move) => board.move(move))
    return board
  }, [chess, ply, latest])
  const goTo = (target) => {
    setLookingAt(target === game.moves.length ? null : target)
    setSelected(null)
    setPromotion(null)
  }
  const sides = useMemo(() => material(shown), [shown])

  // Stockfish's best move for you, worked out only while you want to see it.
  const asking = showHint && active && yourTurn && latest
  const fen = chess.fen()
  const reviewed = useLiveReviews({ stockfish: asking ? [fen] : [] }, null, () => setHintError(true))
  const hint = asking ? reviewed.stockfish?.[fen]?.[0] : undefined
  const hintMove = hint?.pv[0] ?? ''
  const arrows = useMemo(() => moveArrow(hintMove, BEST_ARROW), [hintMove])

  const moves = chess.history({ verbose: true })
  useMoveSound({ game: game.started, ply, moves, active, you: game.playerColor })
  const last = moves[ply - 1]
  const styles = {}
  if (last) styles[last.from] = styles[last.to] = { backgroundColor: 'var(--last)' }
  for (const [square, style] of Object.entries(pickedStyles(chess, selected))) styles[square] = { ...styles[square], ...style }

  const status = () => {
    if (ending) {
      const won = ending.result === (game.playerColor === 'w' ? '1-0' : '0-1')
      const headline = ending.result === '1/2-1/2' ? "It's a draw" : won ? 'You won!' : 'Delta won'
      return `${headline} (${ending.reason})`
    }
    if (!yourTurn) return 'Delta is thinking…'
    return chess.isCheck() ? "You're in check. Your move." : 'Your move'
  }
  // Delta's last move in words, for screen readers: "Delta: knight takes f3."
  const spoken = () => {
    const move = chess.history({ verbose: true }).at(-1)
    if (!move || move.color === game.playerColor) return ''
    if (move.isKingsideCastle()) return 'Delta: castles kingside. '
    if (move.isQueensideCastle()) return 'Delta: castles queenside. '
    return `Delta: ${PIECE_NAMES[move.piece]} ${move.captured ? 'takes' : 'to'} ${move.to}${move.promotion ? `, becomes a ${PIECE_NAMES[move.promotion]}` : ''}. `
  }

  // The last move Delta made. With no thought, it came from the notebook.
  const deltaColor = game.playerColor === 'w' ? 'b' : 'w'
  const lastDelta = chess.turn() === deltaColor ? game.moves.length - 2 : game.moves.length - 1
  const thought = game.thoughts[lastDelta]

  const shownLevel = underway && !over ? game.level : level

  const finished = over && archive.games.find((record) => record.playedAt === game.started.toISOString())

  const deltaName = older ? older.label : CURRENT_NAME
  const strength = older || game.level === FULL_LEVEL ? null : `Level ${game.level}, about ${ratingOf(game.level)}`

  return (
    <main className="game play" hidden={!active}>
      <Player
        className="them"
        name={deltaName}
        note={!over && !yourTurn ? 'Thinking…' : (strength ?? (older ? 'An older Delta' : 'Full strength'))}
        color={deltaColor}
        side={sides[deltaColor]}
        turn={!over && !yourTurn}
        picture={<Logo size={34} />}
      />

      <div className="controls">
        <div className="verdict">
          {/* The names already show whose move it is, so this is only seen when there's more to say. */}
          <p className={over || chess.isCheck() ? 'headline' : 'headline unseen'} aria-live="polite"><span className="unseen">{spoken()}</span><strong>{status()}</strong></p>
          {finished && <button onClick={() => onReview(finished.pgn)}><Icon name="review" /> Review this game</button>}
          {promotion && (
            <div className="choices">
              <span>Promote to:</span>
              {Object.entries(PROMOTIONS).map(([piece, name]) => (
                <button key={piece} onClick={() => play(chess.move({ ...promotion, promotion: piece }))}>
                  {name}
                </button>
              ))}
            </div>
          )}
          <div className="choices">
            <label>
              Opponent
              <select
                value={underway && !over ? game.opponent : opponent}
                disabled={underway && !over}
                onChange={(event) => {
                  setOpponent(event.target.value)
                  if (!over) start(game.playerColor, event.target.value)
                }}
              >
                <option value={CHAMPION}>{CURRENT_NAME} (newest)</option>
                {Object.entries(OPPONENTS).map(([name, { label }]) => <option key={name} value={name}>{label}</option>)}
              </select>
            </label>
            <label>
              Delta's thinking time
              <select value={thinkMs} disabled={instant && !over} onChange={(event) => setThinkMs(Number(event.target.value))}>
                {Object.entries(TIMES).map(([ms, label]) => <option key={ms} value={ms}>{label}</option>)}
              </select>
            </label>
          </div>
          {brainError && (
            <p className="error" role="alert">Delta hit a problem and can't move. Resign to start a new game.</p>
          )}
          {(underway && !over ? game.opponent : opponent) === CHAMPION && (
            <label>
              <span className="ends">
                <strong>Strength</strong>
                <strong className="value">{shownLevel === FULL_LEVEL ? 'Full' : shownLevel}</strong>
              </span>
              <input
                type="range"
                min="1"
                max={FULL_LEVEL}
                value={shownLevel}
                disabled={underway && !over}
                onChange={(event) => {
                  const strength = Number(event.target.value)
                  setLevel(strength)
                  localStorage.setItem('level', strength)
                  if (!over) start(game.playerColor, opponent, strength)
                }}
              />
              <span className="ends"><span>Easy</span><span>Full strength</span></span>
            </label>
          )}
        </div>
      </div>

      <div className="board-row">
        <div className="board">
          <Chessboard
            options={{
              ...BOARD_LOOK,
              id: 'play',
              position: shown.fen(),
              boardOrientation: game.playerColor === 'w' ? 'white' : 'black',
              arrows,
              arrowOptions: ARROWS,
              canDragPiece: ({ square }) => yourTurn && latest && isYours(square),
              onPieceDrop: ({ sourceSquare, targetSquare }) =>
                Boolean(targetSquare) && tryMove(sourceSquare, targetSquare),
              onSquareClick: clickSquare,
              squareStyles: styles,
            }}
          />
        </div>
      </div>

      <Player
        className="you"
        name={yourName}
        note={yourTurn ? 'Your move' : game.playerColor === 'w' ? 'White' : 'Black'}
        color={game.playerColor}
        side={sides[game.playerColor]}
        turn={yourTurn}
      />

      <section className="review-side">
        <section className="verdict">
          <label className="check">
            <Icon name="spark" />
            Delta's thoughts
            <input
              type="checkbox"
              checked={showThoughts}
              onChange={(event) => {
                setShowThoughts(event.target.checked)
                localStorage.setItem('thoughts', event.target.checked ? 'on' : 'off')
              }}
            />
          </label>
          {showThoughts && lastDelta >= 0 && (
            <>
              {hasScore(thought) && (
                <>
                  <div className="thought-bar" aria-hidden="true">
                    <div style={{ width: `${winChance(scoreLine(thought, deltaColor)) * 100}%` }} />
                  </div>
                </>
              )}
              <p className="best">
                <strong>{game.moves[lastDelta]}</strong>
                {hasScore(thought) && <span className="score">{thoughtScore(thought, deltaColor)}</span>}
              </p>
              <p className="muted">
                {thought ? describeThought(thought, deltaColor) : 'From memory'}
              </p>
            </>
          )}
        </section>

        <section className="verdict">
          <label className="check">
            <Icon name="hint" />
            Best move
            <input
              type="checkbox"
              checked={showHint}
              onChange={(event) => {
                setShowHint(event.target.checked)
                localStorage.setItem('hint', event.target.checked ? 'on' : 'off')
              }}
            />
          </label>
          {showHint && hintError && <p className="error" role="alert">Stockfish couldn't start. Reload the page to try again.</p>}
          {showHint && !hintError && (
            <p className="best" aria-live="polite">
              {hint ? (
                <><strong>{readableLine(fen, hint.pv, 1)[0].san}</strong> <span className="score">{formatScore(hint)}</span></>
              ) : (
                asking && <span className="line">…</span>
              )}
            </p>
          )}
        </section>

        <MoveList moves={moves} ply={ply} onSelect={goTo} />
        <Steps ply={ply} last={moves.length} active={active} onGo={goTo} />
        {!latest && <button className="primary" onClick={() => goTo(moves.length)}>Back to the game</button>}
        {over || !game.moves.length ? (
          <div className="new-game">
            <button className="primary" onClick={() => startNow('w')}>{over ? 'New game as White' : 'Play as White'}</button>
            <button onClick={() => startNow('b')}>{over ? 'New game as Black' : 'Play as Black'}</button>
          </div>
        ) : (
          <button onClick={() => setGame({ ...game, resigned: true })}><Icon name="flag" /> Resign</button>
        )}
      </section>
    </main>
  )
}
