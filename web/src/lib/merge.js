// Blends what every variant has taught us into one "Merged Delta".
//
// A clue is the result of one contest: { deltaVersion, kind, players: [{ weights, score }] }
// where everyone in `players` met everyone else equally often, and `kind` is
// 'tournament', 'title' or 'merge'.
import { DELTA_VERSION } from './version.js'
import { WEIGHT_INFO } from './weights.js'

// With fewer rounds than this, luck drowns out most of the clues.
export const ROUNDS_TO_MERGE = 20

// A guess at how much one `step` of one number usually matters: 1 point in 100.
// Clues are doubted until there are enough games to see something that small.
const USUAL_EFFECT = 0.01
const FURTHEST = 2 // steps a number may move in one merge

const names = Object.keys(WEIGHT_INFO)
const inSteps = (weights) => names.map((name) => (weights[name] ?? WEIGHT_INFO[name].start) / WEIGHT_INFO[name].step)

// Clues from a Delta that thought differently may not be true of this one.
const usable = (clues) => clues.filter(({ deltaVersion }) => deltaVersion === DELTA_VERSION)
export const roundsIn = (clues) => usable(clues).filter(({ kind }) => kind === 'tournament').length

// Solves matrix × answer = target. (Gaussian elimination. The matrix made below
// never needs its rows swapped.)
function solve(matrix, target) {
  const rows = matrix.map((row, i) => [...row, target[i]])
  rows.forEach((pivot, i) => {
    for (const row of rows.slice(i + 1)) {
      const times = row[i] / pivot[i]
      for (let k = i; k < row.length; k++) row[k] -= times * pivot[k]
    }
  })
  const answer = []
  for (let i = rows.length - 1; i >= 0; i--) {
    let left = rows[i][rows.length]
    for (let k = i + 1; k < rows.length; k++) left -= rows[i][k] * answer[k]
    answer[i] = left / rows[i][i]
  }
  return answer
}

// Finds the pattern "one step more of this number adds this much to the score" that
// best fits every game (ridge regression). Looking at all the numbers together is
// what untangles which of a variant's changes really helped.
// Returns the weights of Merged Delta: the champion, nudged towards what worked.
export function mergeClues(allClues, champion) {
  const clues = usable(allClues)
  const matrix = names.map(() => names.map(() => 0))
  const target = names.map(() => 0)
  const center = names.map(() => 0) // the average player the clues are about
  let playerGames = 0
  let decisive = 0

  for (const { players } of clues) {
    const points = players.map(({ weights }) => inSteps(weights))
    const average = names.map((_, i) => points.reduce((sum, point) => sum + point[i], 0) / players.length)
    players.forEach(({ score: { wins, draws, losses } }, p) => {
      const games = wins + draws + losses
      const gamesPerRival = games / (players.length - 1)
      const extraPoints = (wins - losses) / 2 // above an even score
      const apart = points[p].map((value, i) => value - average[i])
      for (let i = 0; i < names.length; i++) {
        target[i] += apart[i] * extraPoints
        center[i] += games * points[p][i]
        for (let k = 0; k < names.length; k++) {
          matrix[i][k] += gamesPerRival * players.length * apart[i] * apart[k]
        }
      }
      playerGames += games
      decisive += wins + losses
    })
  }
  if (!decisive) return { ...champion }

  const luck = (0.25 * decisive) / playerGames // how much one game's result varies
  names.forEach((_, i) => (matrix[i][i] += luck / USUAL_EFFECT ** 2))
  const effects = solve(matrix, target)

  const now = inSteps(champion)
  return Object.fromEntries(
    names.map((name, i) => {
      const { step, min, max } = WEIGHT_INFO[name]
      const way = Math.sign(effects[i])
      // Champions crowned along the way may already have moved like this.
      const alreadyMoved = Math.max(0, way * (now[i] - center[i] / playerGames))
      const nudge = Math.max(0, Math.min(FURTHEST, Math.abs(effects[i]) / USUAL_EFFECT - alreadyMoved))
      return [name, Math.max(min, Math.min(max, Math.round(champion[name] + way * nudge * step)))]
    }),
  )
}
