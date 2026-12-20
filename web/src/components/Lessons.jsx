import { useState } from 'react'
import { gamesIn, percent } from '../lib/proof.js'
import { useSchool } from '../lib/school.js'

const AMOUNTS = [
  [0, 'None'],
  [500_000, '500,000'],
  [2_000_000, '2 million'],
  [5_000_000, '5 million'],
  [10_000_000, '10 million'],
]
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
      <progress value={progress.part ?? 0} max="1" />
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

export default function Lessons({ active }) {
  const { school, problem, tell } = useSchool(active)
  const [lessons, setLessons] = useState(2_000_000)
  const [size, setSize] = useState('all')
  const [openingStarts, setOpeningStarts] = useState(false)
  const [asking, setAsking] = useState(false) // so one click can't be sent twice

  const ask = (request) => {
    setAsking(true)
    tell(request).finally(() => setAsking(false))
  }
  const start = (event) => {
    event.preventDefault()
    const sizes = size === 'all' ? Object.keys(SIZES).map(Number) : [Number(size)]
    ask({ action: 'start', lessons, sizes, openingStarts })
  }

  const busy = school?.status === 'running' || school?.status === 'stopping'
  const results = school?.results ?? []

  return (
    <main className="train" hidden={!active}>
      <section className="review-side">
        <form className="verdict" onSubmit={start}>
          <h2>Teach Delta to see better</h2>
          <div className="choices">
            <label>
              New lessons
              <select value={lessons} disabled={busy} onChange={(event) => setLessons(Number(event.target.value))}>
                {AMOUNTS.map(([amount, label]) => (
                  <option key={amount} value={amount} disabled={!amount && !school?.savedLessons}>{label}</option>
                ))}
              </select>
            </label>
            <label>
              Network size
              <select value={size} disabled={busy} onChange={(event) => setSize(event.target.value)}>
                <option value="all">Try all four</option>
                {Object.entries(SIZES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label>
              Exam start
              <select
                value={openingStarts ? 'openings' : 'random'}
                disabled={busy}
                onChange={(event) => setOpeningStarts(event.target.value === 'openings')}
              >
                <option value="random">Random moves</option>
                <option value="openings">Openings</option>
              </select>
            </label>
          </div>
          {/* The keys keep these as separate buttons, so a click on one can't carry over
              to the next. */}
          {busy ? (
            <div className="choices">
              {school.canStopEarly && (
                <button key="enough" type="button" disabled={asking} onClick={() => ask({ action: 'enough' })}>
                  Train now
                </button>
              )}
              <button key="stop" type="button" disabled={asking} onClick={() => ask({ action: 'stop' })}>
                Stop
              </button>
            </div>
          ) : (
            <button key="start" className="primary" disabled={!school || asking}>Start</button>
          )}
          {school?.status === 'running' && school.step && <Doing school={school} />}
          <p className="line" aria-live="polite">
            {{ stopping: 'Stopping…', stopped: 'Stopped.', done: 'Finished.' }[school?.status]}
          </p>
          {school?.status === 'failed' && (
            <p className="error" role="alert">That stopped early. {school.error}</p>
          )}
          {problem && <p className="error" role="alert">{problem}</p>}
        </form>
      </section>

      <section className="review-side">
        {results.length > 0 && (
          <section className="archive" aria-live="polite">
            <h2>Exam results</h2>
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
        <section className="archive">
          <h2>Delta's eyes</h2>
          {school && (
            <p><strong>{SIZES[school.eyes.size] ?? `Size ${school.eyes.size}`}</strong> · {school.eyes.lessons.toLocaleString()} lessons</p>
          )}
          {school && <p className="line">{school.savedLessons.toLocaleString()} saved</p>}
          <p className="line">New eyes reload the page.</p>
        </section>
      </section>
    </main>
  )
}
