import { useEffect, useRef, useState } from 'react'
import { evolve, TITLE_GAMES } from '../lib/evolution.js'
import { useClues } from '../lib/clues.js'
import { ROUNDS_TO_MERGE, roundsIn } from '../lib/merge.js'
import { gamesIn, percent, pointsIn } from '../lib/proof.js'
import { Option } from './Choices.jsx'

const ROUNDS = [1, 5, 10, 20, 100]

// Delta against slightly changed copies of itself. The best one becomes the champion.
export default function Evolve({ shown, onBusy, onMerged, champion, crown, unsaved, retrySave }) {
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
  useEffect(() => onBusy(running), [running])
  useEffect(() => onMerged(merged ?? null), [merged])
  const standings = state && [...state.players].sort((a, b) => pointsIn(b.score) - pointsIn(a.score))

  return (
    <form hidden={!shown} onSubmit={start}>
      <fieldset disabled={running}>
        <Option name="rounds" label="Rounds" options={ROUNDS.map((count) => [count, count])} value={generations} onChange={setGenerations} />
        {clues && (
          <div className="option">
            <span>Clues</span>
            <div className="clues">
              <progress aria-label="Rounds of clues" value={Math.min(rounds, ROUNDS_TO_MERGE)} max={ROUNDS_TO_MERGE} />
              {Math.min(rounds, ROUNDS_TO_MERGE)}/{ROUNDS_TO_MERGE}
            </div>
          </div>
        )}
      </fieldset>
          {/* The keys keep these as two separate buttons, so a click on Stop can't
              carry over to Start. */}
          {running ? (
            <button
              key="stop"
              type="button"
              className="big"
              onClick={() => {
                stop.current()
                setStatus('stopped')
              }}
            >
              Stop
            </button>
          ) : (
            <button key="start" className="primary big" disabled={!clues}>Start</button>
          )}
          {state && (
            <div className="progress">
              {running ? (state.stage === 'merge' ? 'Finale' : `Round ${state.number}/${planned}`) : status === 'done' ? 'Finished' : 'Stopped'}
              {running && state.stage === 'tournament' && ` · tournament ${state.played}/${state.total}`}
              {running && state.title && ` · ${state.challenger} vs champion ${gamesIn(state.title)}/${TITLE_GAMES}`}
              {running && (
                <progress
                  aria-label="Games played"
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
              The new champion couldn't be saved. Check the site is still running, and that Delta hasn't evolved somewhere else.{' '}
              <button type="button" onClick={retrySave}>Try again</button>
            </p>
          )}

        {history.length > 0 && (
          <section aria-live="polite">
            <h3>Title matches</h3>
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
          <section>
            <h3>Round {state.number}</h3>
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
    </form>
  )
}
