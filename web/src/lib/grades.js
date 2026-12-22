import { reviewMoves } from './analysis.js'
import { DEPTH, ENGINE_NAME } from './engine.js'
import { accuracy } from './rating.js'

// Stockfish's verdict on every move, in the form Delta will learn from.
// All scores are from White's side: cp is hundredths of a pawn, mate is moves to mate.
export function buildGrades(record, game, analysis) {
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
