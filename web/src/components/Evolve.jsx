import { useEffect, useRef, useState } from 'react'
import { evolve, PLAYERS, TITLE_GAMES } from '../lib/evolution.js'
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
          <p className="line">
            Each round, the champion and {PLAYERS - 1} slightly different Deltas play a tournament. The best
            variant then plays the champion {TITLE_GAMES} times, and takes over only if it clearly wins.
          </p>
          <p className="line">
            After the last round comes the finale: what every variant taught us is blended into one Merged
            Delta, which plays for the title too. That needs {ROUNDS_TO_MERGE} rounds of clues, and clues are
            kept between runs.
          </p>
          {clues && (
            <p className="line">
              <strong>{rounds} {rounds === 1 ? 'round' : 'rounds'} of clues saved.</strong>{' '}
              {rounds < ROUNDS_TO_MERGE && `${ROUNDS_TO_MERGE - rounds} more to go before a merge.`}
            </p>
          )}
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
            <button key="start" className="primary" disabled={!clues}>Start evolving</button>
          )}
          {state && (
            <div className="progress">
              {running ? (state.stage === 'merge' ? 'Finale: ' : `Round ${state.number} of ${planned}: `) : status === 'done' ? 'Finished. ' : 'Stopped. '}
              {running && state.stage === 'tournament' && `tournament, ${state.played} of ${state.total} games`}
              {running && state.title &&
                `${state.challenger} plays for the title, ${gamesIn(state.title)} of ${TITLE_GAMES} games`}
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
                    <p className="line">
                      {unchanged
                        ? "The clues weren't clear enough to change anything, so there was no match."
                        : `${challenger} scored ${percent(title)} (${title.wins} won, ${title.draws} drawn, ${title.losses} lost)`}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {standings && (
          <section className="archive">
            <h2>Round {state.number} tournament</h2>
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
        <p className="line">
          {champion.generation === 0
            ? 'This is the original Delta. No variant has beaten it yet.'
            : `Generation ${champion.generation}. It won its title match with ${percent(champion.titleMatch)}.`}{' '}
          It's the Delta you play against.
        </p>
        <p className="line">
          These numbers are its simple rules. A small neural network, taught by Stockfish, then corrects
          what they get wrong.
        </p>
        <table className="summary">
          <thead><tr><th>What it cares about</th><th>Original</th><th>Now</th>{merged && <th>Merged</th>}</tr></thead>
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
