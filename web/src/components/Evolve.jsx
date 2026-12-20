import { useEffect, useRef, useState } from 'react'
import { evolve, TITLE_GAMES } from '../lib/evolution.js'
import { useClues } from '../lib/clues.js'
import { ROUNDS_TO_MERGE, roundsIn } from '../lib/merge.js'
import { gamesIn, percent, pointsIn } from '../lib/proof.js'
import { ORIGINAL_WEIGHTS, WEIGHT_INFO } from '../lib/weights.js'

const MOST_GENERATIONS = 100

export default function Evolve({ active, champion, crown, unsaved, retrySave }) {
  const [generations, setGenerations] = useState(5)
  const [status, setStatus] = useState(null) // 'running' | 'done' | 'stopped'
  const [planned, setPlanned] = useState(0)
  const [state, setState] = useState(null) // the latest news from evolve()
  const [history, setHistory] = useState([]) // finished title matches, newest first
  const [error, setError] = useState(null)
  const stop = useRef(null)
  const { clues, problem, addClue, getClues } = useClues()

  useEffect(() => () => stop.current?.(), [])

  const start = (event) => {
    event.preventDefault()
    setStatus('running')
    setPlanned(generations)
    setHistory([])
    setError(null)
    stop.current = evolve({
      champion,
      generations,
      onUpdate: (update) => {
        // The finale has no tournament of its own, so keep showing the last one.
        setState((last) => (update.stage === 'merge' ? { ...last, crowned: undefined, ...update } : update))
        if (update.crowned !== undefined || update.unchanged) setHistory((all) => [update, ...all])
      },
      onCrown: crown,
      onClue: addClue,
      getClues,
      onDone: (problem) => {
        setStatus('done')
        setError(problem?.message ?? null)
      },
    })
  }

  const rounds = clues ? roundsIn(clues) : 0
  const merged = state?.merged
  const running = status === 'running'
  const standings = state && [...state.players].sort((a, b) => pointsIn(b.score) - pointsIn(a.score))

  return (
    <main className="train" hidden={!active}>
      <section className="review-side">
        <form className="verdict" onSubmit={start}>
          <h2>Delta against itself</h2>
          {clues && <p className="line">Clues: {Math.min(rounds, ROUNDS_TO_MERGE)}/{ROUNDS_TO_MERGE} rounds</p>}
          <div className="choices">
            <label>
              Rounds
              <input
                type="number"
                min="1"
                max={MOST_GENERATIONS}
                required
                value={generations || ''}
                disabled={running}
                onChange={(event) => setGenerations(Number(event.target.value))}
              />
            </label>
          </div>
          {/* The keys keep these as two separate buttons, so a click on Stop can't
              carry over to Start. */}
          {running ? (
            <button
              key="stop"
              type="button"
              onClick={() => {
                stop.current()
                setStatus('stopped')
              }}
            >
              Stop
            </button>
          ) : (
            <button key="start" className="primary" disabled={!clues}>Start</button>
          )}
          {state && (
            <div className="progress">
              {running ? (state.stage === 'merge' ? 'Finale' : `Round ${state.number}/${planned}`) : status === 'done' ? 'Finished' : 'Stopped'}
              {running && state.stage === 'tournament' && ` · tournament ${state.played}/${state.total}`}
              {running && state.title && ` · ${state.challenger} vs champion ${gamesIn(state.title)}/${TITLE_GAMES}`}
              {running && (
                <progress
                  value={state.title ? gamesIn(state.title) : state.played}
                  max={state.title ? TITLE_GAMES : state.total}
                />
              )}
            </div>
          )}
          {error && <p className="error" role="alert">Evolving stopped early. {error}</p>}
          {problem && <p className="error" role="alert">{problem}</p>}
          {unsaved && (
            <p className="error" role="alert">
              The new champion couldn't be saved. Check the site is still running.{' '}
              <button type="button" onClick={retrySave}>Try again</button>
            </p>
          )}
        </form>

        {history.length > 0 && (
          <section className="archive" aria-live="polite">
            <h2>Title matches</h2>
            <ul>
              {history.map(({ number, challenger, title, crowned, unchanged }) => (
                <li key={number ?? 'finale'}>
                  <div>
                    <strong>{number ? `Round ${number}` : 'Finale'}: {crowned ? 'new champion!' : 'champion stays'}</strong>
                    <p className="line">{unchanged ? 'No match' : `${challenger} ${percent(title)} · ${title.wins}W ${title.draws}D ${title.losses}L`}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {standings && (
          <section className="archive">
            <h2>Round {state.number}</h2>
            <table className="summary">
              <thead><tr><th>Player</th><th>Points</th><th>Won</th><th>Drawn</th><th>Lost</th></tr></thead>
              <tbody>
                {standings.map(({ name, score }) => (
                  <tr key={name}>
                    <th>{name}</th><td>{pointsIn(score)}</td><td>{score.wins}</td><td>{score.draws}</td><td>{score.losses}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </section>

      <section className="archive">
        <h2>The champion</h2>
        <p className="line">{champion.generation === 0 ? 'The original' : `Generation ${champion.generation} · won ${percent(champion.titleMatch)}`}</p>
        <table className="summary">
          <thead><tr><th>Rule</th><th>Original</th><th>Now</th>{merged && <th>Merged</th>}</tr></thead>
          <tbody>
            {Object.entries(WEIGHT_INFO).map(([name, { label }]) => (
              <tr key={name} className={champion.weights[name] === ORIGINAL_WEIGHTS[name] ? undefined : 'changed'}>
                <th>{label}</th><td>{ORIGINAL_WEIGHTS[name]}</td><td>{champion.weights[name]}</td>{merged && <td>{merged[name]}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  )
}
