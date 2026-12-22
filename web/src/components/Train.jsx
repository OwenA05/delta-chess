import { useEffect, useRef, useState } from 'react'
import { FULL_STRENGTH, LEVELS } from '../lib/levels.js'
import { STOCKFISH_OPENINGS } from '../lib/openings.js'
import { simulate } from '../lib/simulation.js'
import Choices, { Option } from './Choices.jsx'
import { tally } from './Notebook.jsx'

const GAMES = [10, 20, 50, 100, 500]
const OPENING_GAMES = 2 * STOCKFISH_OPENINGS.length
const strength = (level) => (level === FULL_STRENGTH ? 'Full strength' : `${level} Elo`)

// Games against Stockfish, which Delta learns from.
export default function Train({ shown, onBusy, archive, champion }) {
  const [chosenGames, setGames] = useState(20)
  const [start, setStart] = useState('first')
  const openingStarts = start === 'openings'
  const games = openingStarts ? OPENING_GAMES : chosenGames
  const [elo, setElo] = useState(1700)
  const [run, setRun] = useState(null) // { total, played, status: 'playing' | 'done' | 'stopped', error }
  const stop = useRef(null)
  const playing = run?.status === 'playing'

  useEffect(() => () => stop.current?.(), [])
  useEffect(() => onBusy(playing), [playing])

  const begin = (event) => {
    event.preventDefault()
    setRun({ total: games, played: [], status: 'playing' })
    stop.current = simulate({
      games,
      stockfishElo: elo,
      openingStarts,
      champion,
      lookUp: archive.lookUp,
      onGame: (record) => {
        archive.add(record)
        setRun((current) => ({ ...current, played: [...current.played, record] }))
      },
      onDone: (error) => setRun((current) => ({ ...current, status: 'done', error: error?.message })),
    })
  }

  const score = run && tally(run.played)

  return (
    <form hidden={!shown} onSubmit={begin}>
      <fieldset disabled={playing}>
        <div className="option">
          <span aria-hidden="true">Strength <strong>{strength(elo)}</strong></span>
          <Choices name="stockfish" label="Strength" className="levels" values={LEVELS} value={elo} onChange={setElo} nameOf={strength}>
            {(level) => <span className={LEVELS.indexOf(level) <= LEVELS.indexOf(elo) ? 'lit' : undefined} style={{ height: `${32 + LEVELS.indexOf(level) * 7.5}%` }} />}
          </Choices>
        </div>
        <Option name="train-start" label="Start" options={[['first', 'First move'], ['openings', 'Openings']]} value={start} onChange={setStart} />
        {/* From openings, each one is played twice, so the number of games is fixed. */}
        {!openingStarts && <Option name="train-games" label="Games" options={GAMES.map((count) => [count, count])} value={chosenGames} onChange={setGames} />}
      </fieldset>
      {playing ? (
        // The keys keep these as two separate buttons. Otherwise the click on Stop
        // would carry over to Start and begin a new run.
        <button
          key="stop"
          type="button"
          className="big"
          onClick={() => {
            stop.current()
            setRun({ ...run, status: 'stopped' })
          }}
        >
          Stop
        </button>
      ) : (
        <button key="start" className="primary big">Play {games} games</button>
      )}
      {run && (
        <div className="progress" aria-live="polite">
          {run.played.length}/{run.total} · Delta {score.won}W {score.draw}D {score.lost}L{run.status === 'stopped' && ' · Stopped'}
          <progress aria-label="Games played" value={run.played.length} max={run.total} />
        </div>
      )}
      {run?.error && <p className="error" role="alert">Training stopped early. {run.error}</p>}
      {archive.waiting > 0 && <p className="line">{archive.waiting} to grade</p>}
    </form>
  )
}
