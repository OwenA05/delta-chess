import { useEffect, useRef, useState } from 'react'
import { analyseGame, reviewMoves } from './analysis.js'
import { DEPTH, ENGINE_NAME } from './engine.js'
import { readGame } from './game.js'
import { accuracy } from './rating.js'
import { summarize } from './summary.js'

async function request(options) {
  const response = await fetch('/api/games', options)
  if (!response.ok) throw new Error(`The archive answered with error ${response.status}.`)
  return response.json()
}

// The good moves Delta's notebook knows in a position, like ["e2e4"]. The notebook lives on
// the server, because it's too big to send. If the server can't answer, Delta just thinks.
export const lookUp = (fen) =>
  fetch(`/api/notebook?fen=${encodeURIComponent(fen)}`)
    .then((response) => (response.ok ? response.json() : { moves: [] }))
    .then(({ moves }) => moves)
    .catch(() => [])

const notebookSize = () =>
  fetch('/api/notebook')
    .then((response) => (response.ok ? response.json() : null))
    .then((answer) => answer?.size ?? null)
    .catch(() => null)

const save = (record) =>
  request({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(record),
  })

// Stockfish's verdict on every move, in the form Delta will learn from.
// All scores are from White's side: cp is hundredths of a pawn, mate is moves to mate.
function buildGrades(record, game, analysis) {
  const score = ({ cp, mate }) => (mate === undefined ? { cp } : { mate })
  const moves = reviewMoves(game, analysis).map((review, i) => ({
    // Nobody chose the moves of an opening the game started from.
    by: i < (record.opening?.moves ?? 0) ? 'opening' : game.moves[i].color === record.deltaColor ? 'delta' : 'player',
    fen: game.fens[i],
    move: game.moves[i].lan,
    bestMove: analysis[i][0].pv[0],
    scoreBefore: score(analysis[i][0]),
    scoreAfter: score(analysis[i + 1][0]),
    rating: review.rating,
    loss: Number(review.loss.toFixed(4)),
  }))
  const accuracyOf = (who) => accuracy(moves.filter((m) => m.by === who).map((m) => m.loss))
  return {
    engine: ENGINE_NAME,
    depth: DEPTH,
    accuracy: { player: accuracyOf('player'), delta: accuracyOf('delta') },
    moves,
  }
}

// Keeps the list of finished games, and grades any that haven't been graded yet.
export function useArchive() {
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
      await save(record)
      if (notSaved.current.get(record.id) === record) notSaved.current.delete(record.id)
      setUnsaved((ids) => ids.filter((id) => id !== record.id))
      if (record.grades) countPositions()
    } catch {
      setUnsaved((ids) => [...new Set([...ids, record.id])])
    }
  }

  useEffect(() => {
    countPositions()
    request()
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
  const waiting = games.filter((record) => !record.grades)
  const grading = gradeError
    ? undefined
    : (waiting.find(({ id }) => id === gradingId.current) ?? waiting.at(-1))
  gradingId.current = grading?.id
  useEffect(() => {
    if (!grading) return
    const game = readGame(grading.pgn)
    return analyseGame(
      game,
      (analysis) => {
        if (analysis.every(Boolean)) put({ ...grading, grades: buildGrades(grading, game, analysis) })
      },
      (error) => setGradeError(error.message),
    )
  }, [grading?.id])

  return {
    games,
    positions,
    lookUp,
    waiting: waiting.length,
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
