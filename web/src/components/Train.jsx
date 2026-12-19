import { useEffect, useRef, useState } from 'react'
import { FULL_STRENGTH, LEVELS, levelName } from '../lib/levels.js'
import { STOCKFISH_OPENINGS } from '../lib/openings.js'
import { deltaOutcome } from '../lib/record.js'
import { simulate } from '../lib/simulation.js'
import Archive from './Archive.jsx'

const MOST_GAMES = 500
const OPENING_GAMES = 2 * STOCKFISH_OPENINGS.length

const tally = (games) => {
  const count = { win: 0, draw: 0, loss: 0 }
  games.forEach((record) => count[deltaOutcome(record)]++)
  return count
}

export default function Train({ active, archive, champion, onReview }) {
  const [chosenGames, setGames] = useState(20)
  const [openingStarts, setOpeningStarts] = useState(false)
  const games = openingStarts ? OPENING_GAMES : chosenGames
  const [elo, setElo] = useState(1700)
  const [run, setRun] = useState(null) // { total, played, status: 'playing' | 'done' | 'stopped', error }
  const stop = useRef(null)
  const notebook = useRef(archive.notebook)
  notebook.current = archive.notebook

  useEffect(() => () => stop.current?.(), [])

  const start = (event) => {
    event.preventDefault()
    setRun({ total: games, played: [], status: 'playing' })
    stop.current = simulate({
      games,
      stockfishElo: elo,
      openingStarts,
      champion,
      getNotebook: () => notebook.current,
      onGame: (record) => {
        archive.add(record)
        setRun((current) => ({ ...current, played: [...current.played, record] }))
      },
      onDone: (error) => setRun((current) => ({ ...current, status: 'done', error: error?.message })),
    })
  }

  const playing = run?.status === 'playing'
  const score = run && tally(run.played)
  const simulated = archive.games.filter((record) => record.stockfishElo)

  // Delta's moves, and how many of them it already knew.
  const memory = (list) => {
    const moves = list.reduce((sum, record) => sum + record.grades.moves.filter(({ by }) => by === 'delta').length, 0)
    const remembered = list.reduce((sum, record) => sum + record.remembered, 0)
    return moves ? `${Math.round((100 * remembered) / moves)}%` : '–'
  }

  return (
    <main className="train" hidden={!active}>
      <section className="review-side">
        <form className="verdict" onSubmit={start}>
          <h2>Delta against Stockfish</h2>
          <p className="line">
            Delta plays practice games. Stockfish then grades every move, and Delta remembers the good
            ones for next time.
          </p>
          <div className="choices">
            <label>
              Games
              <input
                type="number"
                min="1"
                max={MOST_GAMES}
                required
                value={games || ''}
                disabled={playing || openingStarts}
                onChange={(event) => setGames(Number(event.target.value))}
              />
            </label>
            <label>
              Stockfish strength
              <select value={elo} disabled={playing} onChange={(event) => setElo(LEVELS[event.target.selectedIndex])}>
                {LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level === FULL_STRENGTH ? 'Full strength' : `${level} Elo`}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Games start from
              <select
                value={openingStarts ? 'openings' : 'first'}
                disabled={playing}
                onChange={(event) => setOpeningStarts(event.target.value === 'openings')}
              >
                <option value="first">The first move</option>
                <option value="openings">Opening starts</option>
              </select>
            </label>
          </div>
          {openingStarts && (
            <p className="line">
              Uses {STOCKFISH_OPENINGS.length} popular openings where one side is a bit ahead. Delta plays each one
              twice, once from each side, so it's fair.
            </p>
          )}
          {playing ? (
            // The keys keep these as two separate buttons. Otherwise the click on Stop
            // would carry over to Start and begin a new run.
            <button
              key="stop"
              type="button"
              onClick={() => {
                stop.current()
                setRun({ ...run, status: 'stopped' })
              }}
            >
              Stop
            </button>
          ) : (
            <button key="start" className="primary">Start training</button>
          )}
          {run && (
            <div className="progress" aria-live="polite">
              {{ playing: 'Playing', done: 'Finished', stopped: 'Stopped' }[run.status]}: {run.played.length} of{' '}
              {run.total} games. Delta: {score.win} won, {score.draw} drawn, {score.loss} lost.
              <progress value={run.played.length} max={run.total} />
            </div>
          )}
          {run?.error && <p className="error" role="alert">Training stopped early. {run.error}</p>}
          {archive.waiting > 0 && (
            <p className="line">
              {archive.waiting} {archive.waiting === 1 ? 'game' : 'games'} still to grade. Keep this page open.
            </p>
          )}
        </form>

        <section className="archive">
          <h2>What Delta knows</h2>
          <p><strong>{archive.notebook.size.toLocaleString()}</strong> positions in its notebook</p>
          {simulated.length > 0 && (
            <table className="summary">
              <thead>
                <tr><th>Stockfish</th><th>Games</th><th>Won</th><th>Drawn</th><th>Lost</th><th>From memory</th></tr>
              </thead>
              <tbody>
                {LEVELS.flatMap((level) =>
                  [false, true].map((openings) => [
                    level,
                    openings,
                    simulated.filter((record) => record.stockfishElo === level && Boolean(record.opening) === openings),
                  ]),
                )
                  .filter(([, , list]) => list.length)
                  .map(([level, openings, list]) => {
                    const { win, draw, loss } = tally(list)
                    return (
                      <tr key={`${level} ${openings}`}>
                        <th>{levelName(level)}{openings && ' (openings)'}</th><td>{list.length}</td><td>{win}</td><td>{draw}</td><td>{loss}</td>
                        <td>{memory(list.filter((record) => record.grades))}</td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          )}
        </section>
      </section>

      <section className="review-side">
        <Archive
          title="Training games"
          empty="Training games show up here once they finish."
          games={simulated}
          archive={archive}
          onReview={onReview}
        />
      </section>
    </main>
  )
}
