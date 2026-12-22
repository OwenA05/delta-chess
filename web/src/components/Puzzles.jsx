import { useEffect, useState } from 'react'
import { nextPuzzle, puzzleState } from '../lib/coach.js'
import { waitText } from '../lib/puzzle.js'
import Puzzle from './Puzzle.jsx'
import PuzzleRun from './PuzzleRun.jsx'

// Gives you your own mistakes again, as puzzles with one right first move.
export default function Puzzles({ active, puzzles, progress, grading, practice, onAll, onAnswer, run, onFinish, onReview }) {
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

  return (
    <section>
      {puzzle ? (
        <Puzzle key={`${puzzle.id} ${tries}`} active={active} puzzle={puzzle} progress={progress[puzzle.id]} onAnswer={onAnswer} onFinish={finish} onNext={next} onReview={onReview}>
          {head ?? <h2 className="unseen">Find the best move</h2>}
          <PuzzleRun run={run} finished={finished} />
        </Puzzle>
      ) : (
        <>
          {head}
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
