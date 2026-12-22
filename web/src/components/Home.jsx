import { useMemo } from 'react'
import { Chessboard } from 'react-chessboard'
import { CURRENT_NAME } from '../../scripts/opponents/index.js'
import { BOARD_LOOK } from '../lib/board.js'
import { readGame } from '../lib/game.js'
import { deltaOutcome } from '../lib/record.js'
import Icon from './Icon.jsx'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const ROOMS = [
  { tab: 'train', name: 'Train' },
  { tab: 'evolve', name: 'Evolve' },
  { tab: 'lessons', name: 'Lessons' },
  { tab: 'matches', name: 'Matches' },
]

// The first page: your last game, your score against Delta, and the way to everything else.
export default function Home({ active, games, onGo, onReview }) {
  const yours = useMemo(() => games.filter((record) => !record.stockfishElo), [games])
  const count = (outcome) => yours.filter((record) => deltaOutcome(record) === outcome).length

  const latest = yours[0]
  const last = useMemo(() => {
    try {
      return latest && readGame(latest.pgn)
    } catch {
      return null // a game where nobody moved
    }
  }, [latest?.id])
  const move = last?.moves.at(-1)

  return (
    <main className="home" hidden={!active}>
      <div className="home-top">
        <div className="board">
          <Chessboard
            options={{
              ...BOARD_LOOK,
              id: 'home',
              position: last?.fens.at(-1) ?? START,
              boardOrientation: last && latest.deltaColor === 'w' ? 'black' : 'white',
              allowDragging: false,
              allowDrawingArrows: false,
              squareStyles: move ? { [move.from]: { backgroundColor: 'var(--last)' }, [move.to]: { backgroundColor: 'var(--last)' } } : {},
            }}
          />
        </div>

        <div className="welcome">
          <h2>Can you beat {CURRENT_NAME}?</h2>
          <div className="home-buttons">
            <button className="primary" onClick={() => onGo('play')}><Icon name="play" /> Play Delta</button>
            <button onClick={() => onGo('puzzles')}><Icon name="puzzles" /> Puzzles</button>
            <button onClick={() => onGo('review')}><Icon name="review" /> Review</button>
            <button onClick={() => onGo('coach')}><Icon name="coach" /> Coach</button>
          </div>

          {yours.length > 0 && (
            <dl className="record">
              <div><dt>You won</dt><dd>{count('loss')}</dd></div>
              <div><dt>Draws</dt><dd>{count('draw')}</dd></div>
              <div><dt>Delta won</dt><dd>{count('win')}</dd></div>
            </dl>
          )}
          {last && (
            <p className="last-game">
              <span>
                <strong>Last game:</strong> {{ win: 'Delta won', draw: 'Draw', loss: 'You won' }[deltaOutcome(latest)]} ·{' '}
                {new Date(latest.playedAt).toLocaleDateString([], { dateStyle: 'medium' })}
              </span>
              <button onClick={() => onReview(latest.pgn)} aria-label="Review the last game" title="Review"><Icon name="review" /></button>
            </p>
          )}
        </div>
      </div>

      <h2>Make Delta stronger</h2>
      <nav className="rooms" aria-label="Make Delta stronger">
        {ROOMS.map(({ tab, name }) => (
          <button key={tab} onClick={() => onGo(tab)}>
            <Icon name={tab} size={26} />
            <strong>{name}</strong>
          </button>
        ))}
      </nav>
    </main>
  )
}
