import { useEffect, useRef, useState } from 'react'
import { OPPONENTS } from '../../scripts/opponents/index.js'
import { playMatch } from '../lib/match.js'
import { emptyScore, gamesIn, percent, provenBetter } from '../lib/proof.js'

const GAMES = [20, 40, 100, 200, 400]
const TIMES = { 100: '0.1 s', 300: '0.3 s', 1000: '1 s' }

function verdict(score) {
  if (provenBetter(score)) return 'Clearly better'
  if (provenBetter({ ...score, wins: score.losses, losses: score.wins })) return 'Older one is better!'
  return 'Too close to call'
}

export default function Matches({ active, champion }) {
  const [opponent, setOpponent] = useState('rust-1')
  const [games, setGames] = useState(40)
  const [thinkMs, setThinkMs] = useState(100)
  const [match, setMatch] = useState(null) // { opponent, games, score, status: 'playing' | 'done' | 'stopped', error }
  const [finished, setFinished] = useState([]) // newest first
  const stop = useRef(null)

  useEffect(() => () => stop.current?.(), [])

  const start = (event) => {
    event.preventDefault()
    const plan = { opponent, games, thinkMs, generation: champion.generation }
    let score = emptyScore()
    setMatch({ ...plan, score, status: 'playing' })
    stop.current = playMatch({
      ...plan,
      weights: champion.weights,
      onScore: (latest) => {
        score = latest
        setMatch((current) => ({ ...current, score }))
      },
      onDone: (error) => {
        setMatch((current) => ({ ...current, status: 'done', error: error?.message }))
        if (!error) setFinished((all) => [{ ...plan, score }, ...all])
      },
    })
  }

  const playing = match?.status === 'playing'
  const played = match ? gamesIn(match.score) : 0

  return (
    <main className="train" hidden={!active}>
      <section className="review-side">
        <form className="verdict" onSubmit={start}>
          <h2>Delta against older Deltas</h2>
          <div className="choices">
            <label>
              Opponent
              <select value={opponent} disabled={playing} onChange={(event) => setOpponent(event.target.value)}>
                {Object.entries(OPPONENTS).map(([name, { label }]) => <option key={name} value={name}>{label}</option>)}
              </select>
            </label>
            <label>
              Games
              <select value={games} disabled={playing} onChange={(event) => setGames(Number(event.target.value))}>
                {GAMES.map((count) => <option key={count}>{count}</option>)}
              </select>
            </label>
            <label>
              Time a move
              <select value={thinkMs} disabled={playing} onChange={(event) => setThinkMs(Number(event.target.value))}>
                {Object.entries(TIMES).map(([ms, label]) => <option key={ms} value={ms}>{label}</option>)}
              </select>
            </label>
          </div>
          {/* The keys keep these as two separate buttons, so a click on Stop can't
              carry over to Start. */}
          {playing ? (
            <button
              key="stop"
              type="button"
              onClick={() => {
                stop.current()
                setMatch({ ...match, status: 'stopped' })
              }}
            >
              Stop
            </button>
          ) : (
            <button key="start" className="primary">Start</button>
          )}
          {match && (
            <div className="progress" aria-live="polite">
              {played}/{match.games} · Delta {match.score.wins}W {match.score.draws}D {match.score.losses}L
              {played > 0 && ` · ${percent(match.score)}`}{match.status === 'stopped' && ' · Stopped'}
              <progress value={played} max={match.games} />
            </div>
          )}
          {match?.error && <p className="error" role="alert">The match stopped early. {match.error}</p>}
        </form>
      </section>

      <section className="review-side">
        <section className="archive">
          <h2>Results</h2>
          {!finished.length && <p className="line">No results yet</p>}
          <ul>
            {finished.map(({ opponent: name, thinkMs: time, score }, i) => (
              <li key={finished.length - i}>
                <div>
                  <strong>{OPPONENTS[name].label}: {percent(score)}</strong>
                  <p className="line">{score.wins}W {score.draws}D {score.losses}L · {TIMES[time]} a move · {verdict(score)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </section>
    </main>
  )
}
