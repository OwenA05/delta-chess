// An old Delta, kept so new versions have someone to beat. Don't change it.

// Delta, the chess bot. This is its whole brain, so make it smarter here.
//
// Delta has eyes but no imagination yet: it looks at the board after each of its
// own moves and picks the one it likes most. It doesn't think about what you
// might do next, except for taking back on the square it just moved to.

// Saved with every game, so you can tell which Delta played it. Change it
// whenever you change how Delta chooses moves.
export const DELTA_VERSION = 'eyes-1'

// What each piece is worth, in hundredths of a pawn.
const VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }

// Moves this close to the best count as equally good, so games aren't all the same.
const CLOSE_ENOUGH = 8

// A small bonus for standing on a good square. `row` is 0 on the piece's own back
// row and 7 on the far side. `center` is 0 at the edge and 3 in the middle.
function squareBonus(type, row, column, queensOn) {
  const center = Math.min(row, 7 - row, column, 7 - column)
  const centerColumn = Math.min(column, 7 - column)
  switch (type) {
    case 'p': return row * 4 + (centerColumn === 3 ? row * 6 : 0) // march, middle pawns first
    case 'n': return center * 15
    case 'b': return center * 8
    case 'r': return row === 6 ? 20 : centerColumn * 2 // the seventh row is full of targets
    case 'q': return center * 2
    // Hide in the corner while queens are around, then come out and help.
    case 'k': return queensOn ? (row === 0 && centerColumn <= 2 ? 30 : 0) - row * 15 : center * 10
  }
}

// Delta's eyes: how good the board looks for `color`. Above 0 means ahead.
export function evaluate(chess, color) {
  const pieces = chess.board().flat().filter(Boolean)
  const queensOn = pieces.some(({ type }) => type === 'q')
  let score = 0
  for (const { type, color: owner, square } of pieces) {
    const column = square.charCodeAt(0) - 97
    const rank = Number(square[1]) - 1
    const row = owner === 'w' ? rank : 7 - rank
    const worth = VALUES[type] + squareBonus(type, row, column, queensOn)
    score += owner === color ? worth : -worth
  }
  return score
}

// How much the side to move wins by capturing on `square`, if both sides keep
// taking back with their cheapest piece and stop when it no longer pays.
function tradeValue(chess, square) {
  const target = chess.get(square)
  if (!target || target.color === chess.turn()) return 0
  const cheapest = chess
    .moves({ verbose: true })
    .filter((move) => move.to === square)
    .sort((a, b) => VALUES[a.piece] - VALUES[b.piece])[0]
  if (!cheapest) return 0

  chess.move(cheapest)
  const value = VALUES[target.type] - tradeValue(chess, square)
  chess.undo()
  return Math.max(0, value)
}

function scoreMove(chess, move) {
  chess.move(move)
  let score
  if (chess.isCheckmate()) score = Infinity
  else if (chess.isDraw()) score = 0 // good news when losing, bad news when winning
  else score = evaluate(chess, move.color) - tradeValue(chess, move.to)
  chess.undo()
  return score
}

// `chess` is the current position. Returns the move Delta wants to play.
export function chooseMove(chess) {
  const scored = chess.moves({ verbose: true }).map((move) => ({ move, score: scoreMove(chess, move) }))
  const best = Math.max(...scored.map(({ score }) => score))
  const choices = scored.filter(({ score }) => score >= best - CLOSE_ENOUGH)
  return choices[Math.floor(Math.random() * choices.length)].move
}
