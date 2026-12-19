// Plays one quick game between two sets of weights.
import { Chess } from 'chess.js'
import { loadBrain } from './brain.js'
import { ORIGINAL_WEIGHTS } from './weights.js'

const createBrain = await loadBrain()

// Counting positions, not seconds, means a busy computer can't favor one side.
const POSITIONS_PER_MOVE = 20_000
const SHELVES = 2 ** 14 // room to remember 65,000 positions, which is plenty for that

const RANDOM_MOVES = 6
const FAIR = 80 // an opening is fair if neither side is ahead by more than this

// Both sides have to agree it's hopeless, several moves in a row, to stop early.
const HOPELESS = 1000
const HOPELESS_MOVES = 6
const LONGEST_GAME = 300

// A few random moves, so games start in different but fair positions.
const judge = createBrain({ weights: ORIGINAL_WEIGHTS, shelves: SHELVES })
export function makeOpening() {
  while (true) {
    const chess = new Chess()
    for (let i = 0; i < RANDOM_MOVES; i++) {
      const moves = chess.moves()
      chess.move(moves[Math.floor(Math.random() * moves.length)])
      if (chess.isGameOver()) break
    }
    if (chess.isGameOver()) continue
    const { score } = judge.think(chess, { maxPositions: POSITIONS_PER_MOVE })
    if (Math.abs(score) <= FAIR) return chess.history()
  }
}

// Returns 1 if White won, 0 if Black won, or 0.5 for a draw.
export function playGame({ white, black, opening }) {
  const brains = {
    w: createBrain({ weights: white, shelves: SHELVES }),
    b: createBrain({ weights: black, shelves: SHELVES }),
  }
  const result = finishGame(brains, opening)
  brains.w.destroy()
  brains.b.destroy()
  return result
}

function finishGame(brains, opening) {
  const chess = new Chess()
  opening.forEach((move) => chess.move(move))
  let hopeless = 0 // above 0 counts moves where White is winning easily, below 0 Black

  for (let i = 0; i < LONGEST_GAME && !chess.isGameOver(); i++) {
    const side = chess.turn()
    const move = brains[side].think(chess, { maxPositions: POSITIONS_PER_MOVE })
    chess.move({ from: move.from, to: move.to, promotion: move.promotion })

    const whiteScore = side === 'w' ? move.score : -move.score
    if (whiteScore > HOPELESS) hopeless = Math.max(0, hopeless) + 1
    else if (whiteScore < -HOPELESS) hopeless = Math.min(0, hopeless) - 1
    else hopeless = 0
    if (hopeless >= HOPELESS_MOVES) return 1
    if (hopeless <= -HOPELESS_MOVES) return 0
  }
  if (chess.isCheckmate()) return chess.turn() === 'b' ? 1 : 0
  return 0.5
}
