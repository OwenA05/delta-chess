import { useEffect, useState } from 'react'
import { nextPuzzle, puzzleState } from '../lib/coach.js'
import { waitText } from '../lib/puzzle.js'
import Icon from './Icon.jsx'
import Puzzle from './Puzzle.jsx'
import PuzzleRun from './PuzzleRun.jsx'

// Gives you your own mistakes again, as puzzles with one right first move. `why` is the kind where
// you play the other side. `onWhy` switches kinds, if there are any of the other one.
export default function Puzzles({ active, puzzles, progress, grading, practice, why, onWhy, onAll, onAnswer, run, onFinish, onReview }) {
  const [puzzle, setPuzzle] = useState(() => nextPuzzle(puzzles, progress))
  const [tries, setTries] = useState(0) // how many puzzles have been shown, so a repeat starts afresh
  const [finished, setFinished] = useState(false)

  const finish = (result) => {
    setFinished(true)
    return onFinish(result)
  }
  const next = (options) => {
    setFinished(false)
    setPuzzle(nextPuzzle(puzzles, progress, { not: puzzle?.id, ...options }))
    setTries(tries + 1)
  }
  // Grading can find new puzzles, and waiting ones can come due, while there's nothing to show.
  useEffect(() => {
    if (puzzle) return
    const look = () => setPuzzle(nextPuzzle(puzzles, progress))
    look()
    const timer = setInterval(look, 20_000)
    return () => clearInterval(timer)
  }, [puzzle, puzzles, progress])

  const waiting = puzzles.filter(({ id }) => puzzleState(progress[id]) === 'again').map(({ id }) => progress[id].due)

  // Only a skill you picked yourself is named, because a name like "Forks" gives the answer away.
  const head = practice && (
    <div className="puzzle-head">
      <h2>{practice.title}</h2>
      <button onClick={onAll}>All puzzles</button>
    </div>
  )

  const kinds = onWhy && (
    <div className="puzzle-kinds" role="group" aria-label="Kind of puzzle">
      <button aria-pressed={!why} onClick={() => onWhy(false)}><Icon name="best" size={30} /> Best move</button>
      <button aria-pressed={why} onClick={() => onWhy(true)}><Icon name="why" size={30} /> Why was it bad?</button>
    </div>
  )

  return (
    <section>
      {puzzle ? (
        <Puzzle key={`${puzzle.id} ${tries}`} active={active} puzzle={puzzle} progress={progress[puzzle.id]} onAnswer={onAnswer} onFinish={finish} onNext={next} onReview={onReview}>
          {head ?? <h2 className="unseen">{why ? 'Why was it bad?' : 'Find the best move'}</h2>}
          {kinds}
          <PuzzleRun run={run} finished={finished} />
        </Puzzle>
      ) : (
        <>
          {head}
          {kinds}
          <div className="verdict puzzle-empty">
            {waiting.length > 0 ? (
              <>
                <p>Next puzzle in {waitText(Math.min(...waiting) - Date.now())}</p>
                <button onClick={() => next({ early: true, not: undefined })}>Practice now</button>
              </>
            ) : (
              <p>{puzzles.length ? 'All solved!' : grading ? 'Looking for puzzles…' : 'No puzzles yet'}</p>
            )}
          </div>
        </>
      )}
    </section>
  )
}
