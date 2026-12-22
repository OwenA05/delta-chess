import { useEffect, useRef, useState } from 'react'
import { newClimb, openPuzzle, pickPuzzle, score } from '../lib/endless.js'
import { isBig } from '../lib/run.js'
import Puzzle from './Puzzle.jsx'
import PuzzleRun from './PuzzleRun.jsx'

async function request(data) {
  const response = await fetch('/api/puzzles', data && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!response.ok) throw new Error(`The site answered with error ${response.status}.`)
  return response.json()
}

// Puzzles that never run out, and get harder as your rating goes up.
export default function Endless({ active }) {
  const [opened, setOpened] = useState(active) // nothing is loaded until you first look
  const [climb, setClimb] = useState(null)
  const [puzzle, setPuzzle] = useState(null)
  const [change, setChange] = useState(null) // what this puzzle did to your rating, once it's decided
  const [empty, setEmpty] = useState(false)
  const [error, setError] = useState(null)
  const seen = useRef(new Set())

  const save = (data) => request(data).catch(() => setError("That couldn't be saved. Check the site is still running, then reload the page."))

  const show = async (now) => {
    try {
      // The one you were on comes back, so reloading the page can't skip a hard one.
      const row = now.current ?? (await pickPuzzle(now, seen.current))
      setEmpty(!row)
      setPuzzle(row && openPuzzle(row))
      setChange(null)
      setClimb({ ...now, current: row })
      if (row && !now.current) save({ climb: { ...now, current: row } })
    } catch (problem) {
      setError(`Couldn't open the puzzles. ${problem.message}`)
    }
  }

  useEffect(() => {
    if (active) setOpened(true)
  }, [active])
  useEffect(() => {
    if (!opened) return
    request()
      .then((saved) => {
        seen.current = new Set(saved.seen)
        return show(saved.climb ?? newClimb())
      })
      .catch((problem) => setError(`Couldn't open your rating. ${problem.message}`))
  }, [opened])

  // Counts straight away, so a miss still counts if you leave before the end.
  const count = (result) => {
    const next = score(climb, result, puzzle.kind)
    seen.current.add(puzzle.id)
    setClimb(next)
    setChange(next.rating - climb.rating)
    save({ climb: next, seen: puzzle.id })
    return next
  }
  // Returns true if it's worth a bigger moment.
  const finish = (result) => {
    if (result === 'missed') return false
    const next = count(result)
    return isBig({ results: next.results, streak: next.wins })
  }

  return (
    <main className="endless" hidden={!active}>
      {error && <p className="error" role="alert">{error}</p>}
      {puzzle && (
        <Puzzle key={puzzle.id} active={active} puzzle={puzzle} onMiss={() => count('missed')} onFinish={finish} onNext={() => show(climb)}>
          <div className="puzzle-head">
            <h2>Find the best move</h2>
            <span className="climb" title="Your puzzle rating" aria-live="polite">
              <span className="unseen">Rating</span> {climb.rating}
              {change !== null && <span key={change} className={change < 0 ? 'down' : 'up'}>{change < 0 ? '−' : '+'}{Math.abs(change)}</span>}
            </span>
          </div>
          <PuzzleRun run={{ results: climb.results, streak: climb.wins, best: climb.best }} finished={change !== null} />
        </Puzzle>
      )}
      {empty && <div className="verdict puzzle-empty"><p>All solved!</p></div>}
    </main>
  )
}
