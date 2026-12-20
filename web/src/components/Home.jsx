import { useMemo } from 'react'
import { Chessboard } from 'react-chessboard'
import { CURRENT_NAME } from '../../scripts/opponents/index.js'
import { BOARD_LOOK } from '../lib/board.js'
import { readGame } from '../lib/game.js'
import { deltaOutcome } from '../lib/record.js'
import Icon from './Icon.jsx'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const ROOMS = [
  { tab: 'train', name: 'Train', about: 'Delta plays Stockfish and learns from its mistakes.' },
  { tab: 'evolve', name: 'Evolve', about: 'Ten versions of Delta compete, and the best one stays.' },
  { tab: 'lessons', name: 'Lessons', about: 'Teach Delta to see who is winning.' },
  { tab: 'matches', name: 'Matches', about: 'The newest Delta takes on the older ones.' },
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
          <p>Delta is a chess engine that started out playing random moves. Now it sometimes beats Stockfish at full strength. You can set how hard it plays.</p>
          <div className="home-buttons">
            <button className="primary" onClick={() => onGo('play')}><Icon name="play" /> Play Delta</button>
            <button onClick={() => onGo('review')}><Icon name="review" /> Review a game</button>
            <button onClick={() => onGo('coach')}><Icon name="coach" /> Find your weaknesses</button>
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
                <strong>Your last game:</strong> {{ win: 'Delta won', draw: 'a draw', loss: 'you won' }[deltaOutcome(latest)]} by {latest.reason} on{' '}
                {new Date(latest.playedAt).toLocaleDateString([], { dateStyle: 'medium' })}.
              </span>
              <button onClick={() => onReview(latest.pgn)}>See what happened</button>
            </p>
          )}
        </div>
      </div>

      <h2>Make Delta stronger</h2>
      <nav className="rooms" aria-label="Make Delta stronger">
        {ROOMS.map(({ tab, name, about }) => (
          <button key={tab} onClick={() => onGo(tab)}>
            <Icon name={tab} size={26} />
            <strong>{name}</strong>
            <span className="line">{about}</span>
          </button>
        ))}
      </nav>
    </main>
  )
}
