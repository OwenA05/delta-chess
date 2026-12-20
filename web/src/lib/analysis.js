import { analyseAll } from './engine.js'
import { finishedLines } from './game.js'
import { rateMove } from './rating.js'

// Runs Stockfish, or another engine from reviewers.js, on every position in a game. Calls onUpdate with the results so
// far, one entry per position. Returns a function that cancels the work.
export function analyseGame(game, onUpdate, onError, create) {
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
