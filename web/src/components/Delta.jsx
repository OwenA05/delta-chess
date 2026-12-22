import { useEffect, useState } from 'react'
import { useSchool } from '../lib/school.js'
import Archive from './Archive.jsx'
import Evolve from './Evolve.jsx'
import Icon from './Icon.jsx'
import Lessons from './Lessons.jsx'
import Matches from './Matches.jsx'
import Notebook from './Notebook.jsx'
import Rules from './Rules.jsx'
import Train from './Train.jsx'

const JOBS = { train: ['Stockfish', 'fish'], evolve: ['Evolve', 'evolve'], lessons: ['Lessons', 'lessons'], matches: ['Matches', 'matches'] }

const Total = ({ value, one, many }) => (
  <div><strong>{value?.toLocaleString() ?? '–'}</strong> {value === 1 ? one : many}</div>
)

// Everything about Delta itself: what it has learned, and four ways to make it better.
// `champion` is null until it has loaded.
export default function Delta({ active, archive, champion, championship, onReview }) {
  // Remembered, because the page reloads when Delta gets new eyes.
  const [job, setJob] = useState(() => sessionStorage.getItem('job') ?? 'train')
  useEffect(() => sessionStorage.setItem('job', job), [job])
  const [busy, setBusy] = useState({}) // which jobs are running
  const [merged, setMerged] = useState(null)
  const { school, problem, tell } = useSchool(active)
  const games = archive.games.filter((record) => record.stockfishElo)

  // Each job says when it starts and stops.
  const pane = (name) => ({ shown: job === name, onBusy: (running) => setBusy((all) => ({ ...all, [name]: running })) })

  return (
    <main className="coach delta" hidden={!active}>
      <div className="insights">
        <div className="phases">
          <Total value={archive.positions} one="position" many="positions" />
          <Total value={games.length} one="training game" many="training games" />
          <Total value={school?.eyes.lessons} one="lesson" many="lessons" />
          <Total value={champion?.generation} one="generation" many="generations" />
        </div>

        <Notebook games={games} />

        <section className="bars trainer set-up">
          <div className="jobs" role="group" aria-label="Ways to train">
            {Object.entries(JOBS).map(([name, [label, icon]]) => (
              <button key={name} aria-pressed={job === name} onClick={() => setJob(name)}>
                <Icon name={icon} size={28} /> {label}
                {busy[name] && <span className="running" role="img" aria-label="running" title="Running" />}
              </button>
            ))}
          </div>
          {/* All four stay loaded, so looking at another one never stops the training. */}
          {champion && (
            <>
              <Train {...pane('train')} archive={archive} champion={champion} />
              <Evolve {...pane('evolve')} champion={champion} {...championship} onMerged={setMerged} />
              <Matches {...pane('matches')} champion={champion} />
            </>
          )}
          <Lessons {...pane('lessons')} school={school} problem={problem} tell={tell} />
        </section>

        {champion && <Rules champion={champion} merged={merged} />}
        <Archive title="Training games" empty="No games yet" games={games} archive={archive} onReview={onReview} />
      </div>
    </main>
  )
}
