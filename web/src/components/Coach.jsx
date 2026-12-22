import { useMemo, useState } from 'react'
import { allMistakes, makePuzzles, puzzleState } from '../lib/coach.js'
import { useCoaching } from '../lib/coaching.js'
import { addResult, isBig, newRun, saveBest } from '../lib/run.js'
import AddGames from './AddGames.jsx'
import OpeningReport from './OpeningReport.jsx'
import Puzzles from './Puzzles.jsx'
import Weaknesses from './Weaknesses.jsx'

// Finds what goes wrong in your own games, and turns it into practice.
// Calls onReview with a saved game and a place in it.
export default function Coach({ active, onReview }) {
  const coaching = useCoaching()
  const { games, graded, progress, loaded, error, paused, grading, part, waiting, minutesLeft, pause } = coaching
  const [view, setView] = useState('weaknesses')
  const [practice, setPractice] = useState(null) // { key, title } to only get one kind of puzzle
  const [run, setRun] = useState(newRun) // kept here so it lasts when you look at another tab
  const [adding, setAdding] = useState(false)

  const mistakes = useMemo(() => allMistakes(graded), [graded])
  const puzzles = useMemo(() => makePuzzles(mistakes), [mistakes])
  const open = puzzles.filter(({ id }) => puzzleState(progress[id]) !== 'learned').length

  const show = (name) => {
    setView(name)
    setPractice(null)
  }
  // Returns true if it's worth a bigger moment.
  const finish = (result) => {
    const next = addResult(run, result)
    saveBest(next)
    setRun(next)
    return isBig(next)
  }
  const review = ({ record, ply }) => onReview(record, ply)

  const viewButton = (name, label) => (
    <button aria-pressed={view === name} onClick={() => show(name)}>{label}</button>
  )

  return (
    <main className="coach" hidden={!active}>
      {error && <p className="error" role="alert">{error}</p>}
      {games.length > 0 && (
          <div className="coach-head">
            <div className="views" role="group" aria-label="What to show">
              {viewButton('weaknesses', 'Weaknesses')}
              {viewButton('puzzles', open ? `Puzzles ${open}` : 'Puzzles')}
              {viewButton('openings', 'Openings')}
            </div>
            <button aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? 'Close' : 'Add games'}</button>
          </div>
      )}
      {loaded && (adding || !games.length) && <AddGames coaching={coaching} first={!games.length} onAdded={() => setAdding(true)} />}

      {games.length > 0 && (
        <>
          {waiting > 0 && !error && (
            <div className="grading">
              <progress aria-label="Games graded" value={games.length - waiting + (grading ? part : 0)} max={games.length} />
              <span className="line">{games.length - waiting}/{games.length}{minutesLeft && ` · ${minutesLeft} min`}</span>
              <button onClick={() => pause(!paused)}>{paused ? 'Resume' : 'Pause'}</button>
            </div>
          )}

          {graded.length > 0 && (
            <>
              {view === 'weaknesses' && (
                <Weaknesses
                  records={graded}
                  mistakes={mistakes}
                  onReview={review}
                  onPractice={(choice) => {
                    setView('puzzles')
                    setPractice(choice)
                    window.scrollTo(0, 0)
                  }}
                />
              )}
              {view === 'puzzles' && (
                <Puzzles
                  key={practice?.key ?? 'all'}
                  active={active}
                  puzzles={practice ? puzzles.filter(({ kind, side }) => `${kind}-${side}` === practice.key) : puzzles}
                  progress={progress}
                  grading={waiting > 0}
                  practice={practice}
                  onAll={() => setPractice(null)}
                  onAnswer={coaching.answer}
                  run={run}
                  onFinish={finish}
                  onReview={review}
                />
              )}
              {view === 'openings' && <OpeningReport records={graded} mistakes={mistakes} onReview={review} />}
            </>
          )}
        </>
      )}
    </main>
  )
}
