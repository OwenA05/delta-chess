import { useEffect, useRef, useState } from 'react'
import { newClimb, openPuzzle, pickPuzzle, score } from '../lib/endless.js'
import { isBig } from '../lib/run.js'
import Icon from './Icon.jsx'
import Puzzle from './Puzzle.jsx'
import PuzzleCard from './PuzzleCard.jsx'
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
  const [past, setPast] = useState([]) // the puzzles you've finished since opening the page
  const [look, setLook] = useState(null) // { at, tries } while you're back at one of them
  const [empty, setEmpty] = useState(false)
  const [error, setError] = useState(null)
  const seen = useRef(new Set())
  const moving = useRef(false)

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

  const next = async () => {
    if (moving.current) return // pressed twice
    moving.current = true
    if (past.at(-1) !== puzzle) setPast([...past, puzzle])
    await show(climb)
    moving.current = false
  }
  const backFrom = (at) => (at > 0 ? () => setLook({ at: at - 1, tries: 0 }) : undefined)

  // `counted` is false for a puzzle you're trying again.
  const cardFor = (counted, onNext, onBack) => (result, onHide) => (
    <PuzzleCard result={result} change={counted ? change : null} rating={climb.rating} streak={climb.wins} onNext={onNext} onBack={onBack} onHide={onHide} />
  )
  const head = (counted) => (
    <>
      <h2 className="unseen">Find the best move</h2>
      <PuzzleRun run={{ results: climb.results, streak: climb.wins, best: climb.best }} finished={change !== null}>
        <Icon name="puzzles" size={36} />
        <span className="climb" title="Your puzzle rating" aria-live="polite">
          <span className="unseen">Rating</span> {climb.rating}
          {counted && change !== null && <span key={change} className={change < 0 ? 'down' : 'up'}>{change < 0 ? '−' : '+'}{Math.abs(change)}</span>}
        </span>
      </PuzzleRun>
    </>
  )

  const old = look && past[look.at]
  const forward = () => setLook(null)

  return (
    <main className="endless" hidden={!active}>
      {error && <p className="error" role="alert">{error}</p>}
      {puzzle && (
        // Only hidden while you look back, so it's right where you left it.
        <div hidden={Boolean(old)}>
          <Puzzle
            key={puzzle.id}
            active={active && !old}
            puzzle={puzzle}
            onMiss={() => count('missed')}
            onFinish={finish}
            onNext={next}
            onBack={backFrom(past.length)}
            card={cardFor(true, next, backFrom(past.length))}
          >
            {head(true)}
          </Puzzle>
        </div>
      )}
      {old && (
        <Puzzle
          key={`${old.id} ${look.tries}`}
          active={active}
          puzzle={old}
          lookBack={!look.tries}
          onFinish={() => false}
          onNext={forward}
          onBack={backFrom(look.at)}
          onAgain={() => setLook({ ...look, tries: look.tries + 1 })}
          card={cardFor(false, forward, backFrom(look.at))}
        >
          {head(false)}
        </Puzzle>
      )}
      {empty && <div className="verdict puzzle-empty"><p>All solved!</p></div>}
    </main>
  )
}
