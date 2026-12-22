import { useEffect, useState } from 'react'
import { gamesIn, percent } from '../lib/proof.js'
import { Option } from './Choices.jsx'

const AMOUNTS = [[0, 'None'], [500_000, '500K'], [2_000_000, '2M'], [5_000_000, '5M'], [10_000_000, '10M']]
const SIZES = { 64: 'Small', 128: 'Medium', 256: 'Large', 512: 'Huge' }

function timeLeft(ms) {
  if (ms === null) return '…'
  const minutes = Math.round(ms / 60_000)
  if (minutes < 1) return '< 1 min'
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

function Doing({ school }) {
  const { step, size, progress, msLeft, lessons, sizes } = school
  const network = SIZES[size]?.toLowerCase()
  const which = sizes.length > 1 && size ? ` (${sizes.indexOf(size) + 1}/${sizes.length})` : ''
  return (
    <div className="progress">
      <strong>
        {step === 'lessons' && '1. Lessons'}
        {step === 'training' && `2. Training ${network}${which}`}
        {step === 'exam' && `3. Exam ${network}${which}`}
      </strong>
      <progress aria-label="This step" value={progress.part ?? 0} max="1" />
      <span>
        {step === 'lessons' && `${(progress.made ?? 0).toLocaleString()}/${lessons.toLocaleString()} · `}
        {step === 'exam' &&
          progress.score &&
          `${gamesIn(progress.score)} games · ${percent(progress.score)} · `}
        {timeLeft(msLeft)}
      </span>
    </div>
  )
}

// Trains new eyes on positions that a deep search has judged. `school` is null until it has loaded.
export default function Lessons({ shown, onBusy, school, problem, tell }) {
  const [lessons, setLessons] = useState(2_000_000)
  const [size, setSize] = useState('all')
  const [start, setStart] = useState('random') // how the exam games start
  const [asking, setAsking] = useState(false) // so one click can't be sent twice

  const ask = (request) => {
    setAsking(true)
    tell(request).finally(() => setAsking(false))
  }
  const begin = (event) => {
    event.preventDefault()
    const sizes = size === 'all' ? Object.keys(SIZES).map(Number) : [Number(size)]
    ask({ action: 'start', lessons, sizes, openingStarts: start === 'openings' })
  }

  const busy = school?.status === 'running' || school?.status === 'stopping'
  const results = school?.results ?? []
  useEffect(() => onBusy(busy), [busy])
  // Without new lessons, there must be some saved ones to learn from.
  const amounts = AMOUNTS.filter(([amount]) => amount || !school || school.savedLessons)

  return (
    <form hidden={!shown} onSubmit={begin}>
      <fieldset disabled={busy}>
        <Option name="new-lessons" label="New lessons" options={amounts} value={lessons} onChange={setLessons} />
        <Option name="network" label="Network" options={[['all', 'All'], ...Object.entries(SIZES)]} value={size} onChange={setSize} />
        <Option name="exam-start" label="Exam" options={[['random', 'Random moves'], ['openings', 'Openings']]} value={start} onChange={setStart} />
      </fieldset>
          {/* The keys keep these as separate buttons, so a click on one can't carry over
              to the next. */}
          {busy ? (
            <div className="stops">
              {school.canStopEarly && (
                <button key="enough" type="button" className="big" disabled={asking} onClick={() => ask({ action: 'enough' })}>
                  Train now
                </button>
              )}
              <button key="stop" type="button" className="big" disabled={asking} onClick={() => ask({ action: 'stop' })}>
                Stop
              </button>
            </div>
          ) : (
            <button key="start" className="primary big" disabled={!school || asking}>Start</button>
          )}
          {school?.status === 'running' && school.step && <Doing school={school} />}
          <p className="line" aria-live="polite">
            {{ stopping: 'Stopping…', stopped: 'Stopped.', done: 'Finished.' }[school?.status]}
          </p>
          {school?.status === 'failed' && (
            <p className="error" role="alert">That stopped early. {school.error}</p>
          )}
          {problem && <p className="error" role="alert">{problem}</p>}
          {school && (
            <p className="line">Now: {(SIZES[school.eyes.size] ?? `size ${school.eyes.size}`).toLowerCase()} network · {school.savedLessons.toLocaleString()} lessons saved</p>
          )}

        {results.length > 0 && (
          <section aria-live="polite">
            <h3>Exam results</h3>
            <ul>
              {results.map(({ size: taken, offBy, before, score, passed }) => (
                <li key={taken}>
                  <div>
                    <strong>{SIZES[taken]} network: {passed ? 'passed!' : "didn't pass"}</strong>
                    <p className="line">{percent(score)} · {score.wins}W {score.draws}D {score.losses}L · error {offBy.toFixed(1)} (rules {before.toFixed(1)})</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
    </form>
  )
}
