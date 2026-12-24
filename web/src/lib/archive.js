import { useEffect, useRef, useState } from 'react'
import { analyseGame } from './analysis.js'
import { readGame } from './game.js'
import { buildGrades } from './grades.js'
import { DELTA_GRADES } from './notebook.js'
import { ask } from './site.js'
import { summarize } from './summary.js'
import { DELTA_VERSION } from './version.js'

// The good moves Delta's notebook knows in a position, like ["e2e4"]. The notebook lives on
// the server, because it's too big to send. If the server can't answer, Delta just thinks.
export const lookUp = (fen) =>
  ask(`notebook?fen=${encodeURIComponent(fen)}`)
    .then(({ moves }) => moves)
    .catch(() => [])

const notebookSize = () =>
  ask('notebook')
    .then(({ size }) => size)
    .catch(() => null)

// Keeps the list of finished games, and grades any against you that haven't been graded
// yet, once `grade` is true. Training games are graded by Stockfish, in `npm run train`.
export function useArchive({ grade }) {
  const [games, setGames] = useState([])
  const [unsaved, setUnsaved] = useState([])
  const [loadError, setLoadError] = useState(null)
  const [gradeError, setGradeError] = useState(null)
  const [positions, setPositions] = useState(null) // how many positions the notebook knows
  const countPositions = () => notebookSize().then((size) => size !== null && setPositions(size))

  // Simulated games can finish at the same moment, so check ids against a list
  // that's always up to date.
  const seen = useRef(new Set())
  // Full records that couldn't be saved yet. The list only keeps summaries, so a retry must
  // send these, or the file would lose its grades.
  const notSaved = useRef(new Map())

  const put = async (record) => {
    seen.current.add(record.id)
    notSaved.current.set(record.id, record)
    // The page keeps the summary, as if it came from the server. The full record is saved.
    setGames((all) => [summarize(record), ...all.filter(({ id }) => id !== record.id)].sort((a, b) => b.id.localeCompare(a.id)))
    try {
      await ask('games', record)
      if (notSaved.current.get(record.id) === record) notSaved.current.delete(record.id)
      setUnsaved((ids) => ids.filter((id) => id !== record.id))
      if (record.grades) countPositions()
    } catch {
      setUnsaved((ids) => [...new Set([...ids, record.id])])
    }
  }

  useEffect(() => {
    countPositions()
    ask('games')
      .then((saved) => {
        saved.forEach(({ id }) => seen.current.add(id))
        setGames((all) => {
          const known = new Set(all.map(({ id }) => id))
          return [...all, ...saved.filter(({ id }) => !known.has(id))].sort((a, b) => b.id.localeCompare(a.id))
        })
      })
      .catch((error) => setLoadError(error.message))
  }, [])

  // Finish grading one game before starting another, even if new ones arrive.
  const gradingId = useRef(null)
  const waiting = games.filter((record) => !record.grades && !record.stockfishElo)
  const grading = gradeError || !grade
    ? undefined
    : (waiting.find(({ id }) => id === gradingId.current) ?? waiting.at(-1))
  gradingId.current = grading?.id
  useEffect(() => {
    if (!grading) return
    const game = readGame(grading.pgn)
    return analyseGame(
      game,
      (analysis) => {
        if (analysis.every(Boolean)) put({ ...grading, grades: buildGrades(grading, game, analysis, { engine: DELTA_GRADES, version: DELTA_VERSION }) })
      },
      (error) => setGradeError(error.message),
    )
  }, [grading?.id])

  return {
    games,
    positions,
    lookUp,
    gradingId: grading?.id,
    loadError,
    gradeError,
    unsaved,
    // A finished game never changes, so ignore it if it's already here. Editing the
    // code while the site is open can make the page hand the same game over twice.
    add: (record) => {
      if (!seen.current.has(record.id)) put(record)
    },
    retrySave: () => [...notSaved.current.values()].forEach(put),
  }
}
