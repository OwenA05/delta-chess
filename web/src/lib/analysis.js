import { finishedLines } from './game.js'
import { Grader } from './grader.js'
import { rateMove } from './rating.js'

// Analyses every position, several at once. Calls onResult(index, lines) as each one finishes.
// Returns a function that cancels the work.
function analyseAll(fens, onResult, onError, create) {
  const size = Math.max(1, Math.min(6, Math.floor((navigator.hardwareConcurrency || 2) / 2)))
  const engines = Array.from({ length: Math.min(size, fens.length) }, create)
  let next = 0
  let cancelled = false

  const cancel = () => {
    cancelled = true
    engines.forEach((engine) => engine.stop())
  }

  engines.forEach(async (engine) => {
    try {
      await engine.start()
      while (!cancelled && next < fens.length) {
        const index = next++
        const lines = await engine.analyse(fens[index])
        if (!cancelled) onResult(index, lines)
      }
      engine.stop()
    } catch (error) {
      if (!cancelled) {
        cancel()
        onError(error)
      }
    }
  })

  return cancel
}

// Grades every position in a game. Calls onUpdate with the results so far, one entry per
// position. Returns a function that cancels the work. Delta does it, unless `create` makes
// something else, like the Stockfish that grades training games (scripts/stockfish.js).
export function analyseGame(game, onUpdate, onError, create = () => new Grader()) {
  const results = game.fens.map(finishedLines)
  if (game.drawn) results[results.length - 1] = [{ cp: 0, over: '½-½', pv: [] }]
  const todo = game.fens.map((_, index) => index).filter((index) => !results[index])
  onUpdate([...results])
  return analyseAll(
    todo.map((index) => game.fens[index]),
    (position, lines) => {
      results[todo[position]] = lines
      onUpdate([...results])
    },
    onError,
    create,
  )
}

// One rating per move, or null where the engine hasn't finished yet.
export function reviewMoves(game, analysis) {
  return game.moves.map((move, i) =>
    analysis[i] && analysis[i + 1]
      ? rateMove(move, game.moves[i - 1], analysis[i], analysis[i + 1])
      : null,
  )
}
