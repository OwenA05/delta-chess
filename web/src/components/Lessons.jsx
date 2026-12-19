import { useState } from 'react'
import { OPENINGS } from '../lib/openings.js'
import { gamesIn, percent } from '../lib/proof.js'
import { useSchool } from '../lib/school.js'

const AMOUNTS = [
  [0, 'Use the ones I have'],
  [500_000, '500,000'],
  [2_000_000, '2 million'],
  [5_000_000, '5 million'],
  [10_000_000, '10 million'],
]
const SIZES = { 64: 'Small', 128: 'Medium', 256: 'Large', 512: 'Huge' }

function timeLeft(ms) {
  if (ms === null) return 'working out how long…'
  const minutes = Math.round(ms / 60_000)
  if (minutes < 1) return 'less than a minute left'
  if (minutes < 60) return `about ${minutes} min left`
  return `about ${Math.floor(minutes / 60)} h ${minutes % 60} min left`
}

function Doing({ school }) {
  const { step, size, progress, msLeft, lessons, sizes } = school
  const network = SIZES[size]?.toLowerCase()
  const which = sizes.length > 1 && size ? ` (network ${sizes.indexOf(size) + 1} of ${sizes.length})` : ''
  return (
    <div className="progress">
      <strong>
        {step === 'lessons' && 'Step 1: making lessons'}
        {step === 'training' && `Step 2: training the ${network} network${which}`}
        {step === 'exam' && `Step 3: exam for the ${network} network${which}`}
      </strong>
      <progress value={progress.part ?? 0} max="1" />
      <span>
        {step === 'lessons' && `${(progress.made ?? 0).toLocaleString()} of ${lessons.toLocaleString()} lessons, `}
        {step === 'exam' &&
          progress.score &&
          `${gamesIn(progress.score)} games played, new eyes scoring ${percent(progress.score)}, `}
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
          <p className="line">
            Delta plays quick games against itself, and Stockfish says who's winning in each position. A
            neural network then learns from those lessons, and takes an exam against the eyes Delta has now.
          </p>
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
              Exam games start from
              <select
                value={openingStarts ? 'openings' : 'random'}
                disabled={busy}
                onChange={(event) => setOpeningStarts(event.target.value === 'openings')}
              >
                <option value="random">A few random moves</option>
                <option value="openings">Opening starts</option>
              </select>
            </label>
          </div>
          {openingStarts && (
            <p className="line">
              The exam uses {OPENINGS.length} popular openings where one side is a bit ahead. Both sets of eyes play
              each one from both sides, so it's fair.
            </p>
          )}
          <p className="line">
            {lessons
              ? 'New lessons are added to the ones you have, once they are finished. Delta then trains on all of them.'
              : 'This skips straight to training.'}{' '}
            Bigger networks see better but think slower, so the exam decides.
          </p>
          {/* The keys keep these as separate buttons, so a click on one can't carry over
              to the next. */}
          {busy ? (
            <div className="choices">
              {school.canStopEarly && (
                <button key="enough" type="button" disabled={asking} onClick={() => ask({ action: 'enough' })}>
                  That's enough, start training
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
                    <p className="line">
                      Scored {percent(score)} ({score.wins} won, {score.draws} drawn, {score.losses} lost).{' '}
                      {passed ? 'Delta uses it now.' : 'Delta keeps the eyes it had.'}
                    </p>
                    <p className="line">
                      Its guesses are off by {offBy.toFixed(1)} points out of 100. The simple rules alone are off by{' '}
                      {before.toFixed(1)}.
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="archive">
          <h2>Delta's eyes now</h2>
          {school && (
            <p>
              A <strong>{SIZES[school.eyes.size]?.toLowerCase() ?? `size ${school.eyes.size}`}</strong> network that
              learned from <strong>{school.eyes.lessons.toLocaleString()}</strong> lessons.
            </p>
          )}
          {school && <p className="line">{school.savedLessons.toLocaleString()} lessons are saved on this computer.</p>}
        </section>
        <section className="archive">
          <h2>Good to know</h2>
          <p className="line">
            This keeps going if you close the page, but not if you stop the site. It uses most of your computer,
            so don't run training or evolving at the same time.
          </p>
          <p className="line">
            When new eyes pass, the page reloads to use them. That would end a game you're playing against Delta.
          </p>
        </section>
      </section>
    </main>
  )
}
