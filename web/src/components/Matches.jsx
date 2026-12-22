import { useEffect, useRef, useState } from 'react'
import { OPPONENTS } from '../../scripts/opponents/index.js'
import { playMatch } from '../lib/match.js'
import { emptyScore, gamesIn, percent, provenBetter } from '../lib/proof.js'
import Choices, { Option } from './Choices.jsx'
import Icon from './Icon.jsx'
import { pictureOf } from './NewGame.jsx'
import ResultBar from './ResultBar.jsx'

const GAMES = [20, 40, 100, 200, 400]
const TIMES = [[100, '0.1 s'], [300, '0.3 s'], [1000, '1 s']]
const shortName = (name) => OPPONENTS[name].label.split(' ').at(-1)

function verdict(score) {
  if (provenBetter(score)) return 'Clearly better'
  if (provenBetter({ ...score, wins: score.losses, losses: score.wins })) return 'Older one is better!'
  return 'Too close to call'
}

// The champion against older Deltas, to see how much better it got.
export default function Matches({ shown, onBusy, champion }) {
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
  useEffect(() => onBusy(playing), [playing])
  const played = match ? gamesIn(match.score) : 0

  return (
    <form hidden={!shown} onSubmit={start}>
      <fieldset disabled={playing}>
        <Choices name="match-opponent" label="Opponent" className="rivals" values={Object.keys(OPPONENTS)} value={opponent} onChange={setOpponent} nameOf={(name) => OPPONENTS[name].label}>
          {(name) => <><Icon name={pictureOf(name)} size={30} /> {shortName(name)}</>}
        </Choices>
        <Option name="match-games" label="Games" options={GAMES.map((count) => [count, count])} value={games} onChange={setGames} />
        <Option name="match-time" label="A move" options={TIMES} value={thinkMs} onChange={setThinkMs} />
      </fieldset>
          {/* The keys keep these as two separate buttons, so a click on Stop can't
              carry over to Start. */}
          {playing ? (
            <button
              key="stop"
              type="button"
              className="big"
              onClick={() => {
                stop.current()
                setMatch({ ...match, status: 'stopped' })
              }}
            >
              Stop
            </button>
          ) : (
            <button key="start" className="primary big">Play {games} games</button>
          )}
          {match && (
            <div className="progress" aria-live="polite">
              {played}/{match.games} · Delta {match.score.wins}W {match.score.draws}D {match.score.losses}L
              {played > 0 && ` · ${percent(match.score)}`}{match.status === 'stopped' && ' · Stopped'}
              <progress aria-label="Games played" value={played} max={match.games} />
            </div>
          )}
          {match?.error && <p className="error" role="alert">The match stopped early. {match.error}</p>}
      {finished.length > 0 && (
        <ul className="found results">
          {finished.map(({ opponent: name, thinkMs: time, score }, i) => (
            <li key={finished.length - i}>
              <span><Icon name={pictureOf(name)} size={24} /> {shortName(name)}</span>
              <ResultBar counts={{ won: score.wins, draw: score.draws, lost: score.losses }} />
              <strong>{percent(score)}</strong>
              <small>{verdict(score)} · {new Map(TIMES).get(time)} a move</small>
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}
