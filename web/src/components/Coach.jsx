import { useContext, useEffect, useMemo, useState } from 'react'
import { allMistakes, makePuzzles, makeRecords, puzzleState } from '../lib/coach.js'
import { useCoaching } from '../lib/coaching.js'
import { Me } from '../lib/me.js'
import { addResult, isBig, newRun, saveBest } from '../lib/run.js'
import AddGames from './AddGames.jsx'
import Icon from './Icon.jsx'
import OpeningReport from './OpeningReport.jsx'
import Puzzles from './Puzzles.jsx'
import Weaknesses from './Weaknesses.jsx'

// Finds what goes wrong in your own games, and turns it into practice.
// Calls onReview with a saved game and a place in it.
const NEWEST = 50 // how many of your games are added for you

export default function Coach({ active, onReview }) {
  const { me, found, busy } = useContext(Me)
  const coaching = useCoaching(me?.name)
  const { games, graded, progress, loaded, error, paused, grading, part, waiting, minutesLeft, pause } = coaching
  const [view, setView] = useState('weaknesses')
  const [practice, setPractice] = useState(null) // { key, title } to only get one kind of puzzle
  const [why, setWhy] = useState(false) // which of the two kinds of puzzle
  const [run, setRun] = useState(newRun) // kept here so it lasts when you look at another tab
  const [adding, setAdding] = useState(false)

  // Your newest games come in by themselves once you've said who you are.
  const [fetched, setFetched] = useState(null) // the list that's been added
  const [addError, setAddError] = useState(null)
  useEffect(() => {
    if (!loaded || !found) return
    let stopped = false
    setAddError(null)
    makeRecords(found.games, NEWEST, () => stopped)
      .then((records) => records && coaching.add(records))
      .catch((problem) => !stopped && setAddError(`Your new games couldn't be saved. ${problem.message}`))
      .finally(() => !stopped && setFetched(found))
    return () => {
      stopped = true
    }
  }, [loaded, found])
  const arriving = Boolean(me) && (busy || (found !== null && fetched !== found))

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

  const chosen = practice ? puzzles.filter(({ kind, side }) => `${kind}-${side}` === practice.key) : puzzles
  // If there's only one kind, that's the one you get.
  const kinds = [false, true].filter((kind) => chosen.some((puzzle) => puzzle.why === kind))
  const showWhy = kinds.length === 1 ? kinds[0] : why

  const viewButton = (name, icon, label) => (
    <button aria-pressed={view === name} onClick={() => show(name)}><Icon name={icon} size={24} /> {label}</button>
  )

  return (
    <main className="coach" hidden={!active}>
      {error && <p className="error" role="alert">{error}</p>}
      {addError && <p className="error" role="alert">{addError}</p>}
      {!games.length && arriving && <p className="line" role="status">Loading your games…</p>}
      {games.length > 0 && (
          <div className="coach-head">
            <div className="views" role="group" aria-label="What to show">
              {viewButton('weaknesses', 'coach', 'Weaknesses')}
              {viewButton('puzzles', 'puzzles', open ? `Puzzles ${open}` : 'Puzzles')}
              {viewButton('openings', 'lessons', 'Openings')}
            </div>
            <button aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? 'Close' : 'Add games'}</button>
          </div>
      )}
      {loaded && (adding || (!games.length && !arriving)) && <AddGames key={me?.name} coaching={coaching} first={!games.length} onAdded={() => setAdding(true)} />}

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
                  key={`${practice?.key ?? 'all'} ${showWhy}`}
                  active={active}
                  puzzles={chosen.filter((puzzle) => puzzle.why === showWhy)}
                  why={showWhy}
                  onWhy={kinds.length > 1 ? setWhy : null}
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
