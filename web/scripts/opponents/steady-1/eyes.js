// Delta's eyes: how good does this board look?
// What it cares about, and how much, comes from weights.js. Then the learned eyes
// (learned.js) correct what those simple rules get wrong.
import { createLearnedEyes } from './learned.js'
import learnedEyes from './learned-eyes.json' with { type: 'json' }

const TYPES = ['p', 'n', 'b', 'r', 'q', 'k']

// What a piece is worth on a square. `row` is 0 on the piece's own back row and 7
// on the far side. `center` is 0 at the edge and 3 in the middle.
function pieceWorth(w, type, row, column, queensOn) {
  const center = Math.min(row, 7 - row, column, 7 - column)
  const centerColumn = Math.min(column, 7 - column)
  switch (type) {
    case 'p': return 100 + row * w.pawnMarch + (centerColumn === 3 ? row * w.centerPawn : 0)
    case 'n': return w.knight + center * w.knightCenter
    case 'b': return w.bishop + center * w.bishopCenter
    case 'r': return w.rook + (row === 6 ? w.rookSeventh : centerColumn * w.rookCenter)
    case 'q': return w.queen + center * w.queenCenter
    // Hide in the corner while queens are around, then come out and help.
    case 'k':
      return queensOn
        ? (row === 0 && centerColumn <= 2 ? w.kingCorner : 0) - row * w.kingStray
        : center * w.kingCenter
  }
}

// chess.js keeps the board as 128 slots: 16 per row, from a8, with only the first
// 8 of each row in use.
const SQUARES = Array.from({ length: 128 }, (_, i) => i).filter((i) => !(i & 8))

// Work out every piece's worth on every square just once.
const buildTables = (weights, queensOn) =>
  Object.fromEntries(
    ['w', 'b'].map((color) => [
      color,
      Object.fromEntries(
        TYPES.map((type) => {
          const table = new Int16Array(128)
          for (const i of SQUARES) {
            table[i] = pieceWorth(weights, type, color === 'w' ? 7 - (i >> 4) : i >> 4, i & 7, queensOn)
          }
          return [type, table]
        }),
      ),
    ]),
  )

// Returns evaluate(chess): the score for the side to move. Above 0 means ahead.
export function createEyes(weights, learned = learnedEyes) {
  const simple = createSimpleEyes(weights)
  const correct = createLearnedEyes(learned)
  return (chess) => {
    const { score, settled } = simple(chess)
    return settled ? score : score + correct(chess)
  }
}

// The same without the learned eyes. `settled` means the simple rules know best.
export function createSimpleEyes(weights) {
  const withQueensTable = buildTables(weights, true)
  const withoutQueensTable = buildTables(weights, false)

  // Reused on every call, because making new arrays each time would be slow.
  // Columns are shifted by one, so the columns beside the edge exist but stay empty.
  const whitePawns = new Int8Array(10) // how many on each column
  const blackPawns = new Int8Array(10)
  const whiteRearmost = new Int8Array(10) // the row, from the top, nearest White's side
  const blackRearmost = new Int8Array(10) // the row, from the top, nearest Black's side
  const pawnSquares = new Uint8Array(64)
  const rookSquares = new Uint8Array(64)

  return function look(chess) {
    const board = chess._board
    whitePawns.fill(0)
    blackPawns.fill(0)
    whiteRearmost.fill(-1)
    blackRearmost.fill(8)
    let pawns = 0
    let rooks = 0
    let withQueens = 0
    let withoutQueens = 0
    let queensOn = false
    let minorPieces = 0
    let whiteBishops = 0
    let blackBishops = 0
    let whiteArmy = 0 // pieces besides the king
    let blackArmy = 0

    for (const i of SQUARES) {
      const piece = board[i]
      if (!piece) continue
      const { type, color } = piece
      const white = color === 'w'
      const sign = white ? 1 : -1
      withQueens += sign * withQueensTable[color][type][i]
      withoutQueens += sign * withoutQueensTable[color][type][i]
      if (type === 'k') continue
      if (white) whiteArmy++
      else blackArmy++

      if (type === 'p') {
        const column = (i & 7) + 1
        const row = i >> 4
        pawnSquares[pawns++] = i
        if (white) {
          whitePawns[column]++
          whiteRearmost[column] = Math.max(whiteRearmost[column], row)
        } else {
          blackPawns[column]++
          blackRearmost[column] = Math.min(blackRearmost[column], row)
        }
      } else if (type === 'r') rookSquares[rooks++] = i
      else if (type === 'q') queensOn = true
      else {
        minorPieces++
        if (type === 'b') {
          if (white) whiteBishops++
          else blackBishops++
        }
      }
    }

    // Only kings, plus at most one knight or bishop: nobody can win.
    if (whiteArmy + blackArmy === minorPieces && minorPieces < 2) return { score: 0, settled: true }

    let score = queensOn ? withQueens : withoutQueens
    score += ((whiteBishops > 1) - (blackBishops > 1)) * weights.bishopPair

    for (let column = 1; column <= 8; column++) {
      score -= Math.max(0, whitePawns[column] - 1) * weights.doubledPawn
      score += Math.max(0, blackPawns[column] - 1) * weights.doubledPawn
    }

    // A passed pawn has no enemy pawns ahead of it, on its own column or beside it.
    for (let n = 0; n < pawns; n++) {
      const i = pawnSquares[n]
      const column = (i & 7) + 1
      const row = i >> 4
      if (board[i].color === 'w') {
        if (blackRearmost[column - 1] >= row && blackRearmost[column] >= row && blackRearmost[column + 1] >= row) {
          score += (7 - row) * weights.passedPawn
        }
      } else if (whiteRearmost[column - 1] <= row && whiteRearmost[column] <= row && whiteRearmost[column + 1] <= row) {
        score -= row * weights.passedPawn
      }
    }

    for (let n = 0; n < rooks; n++) {
      const i = rookSquares[n]
      const column = (i & 7) + 1
      if (board[i].color === 'w') score += whitePawns[column] ? 0 : weights.openRook
      else score -= blackPawns[column] ? 0 : weights.openRook
    }

    const { w: whiteKing, b: blackKing } = chess._kings
    if (queensOn) {
      score += (shield(board, whiteKing, -16, 'w') - shield(board, blackKing, 16, 'b')) * weights.kingShield
    }
    if (!blackArmy) score += cornerKing(blackKing, whiteKing)
    if (!whiteArmy) score -= cornerKing(whiteKing, blackKing)
    // Against a lone king, all that's left is to chase it to the edge.
    return { score: chess._turn === 'w' ? score : -score, settled: !whiteArmy || !blackArmy }
  }
}

// How many of the three squares in front of the king hold its own pawns.
function shield(board, king, forward, color) {
  let count = 0
  for (let square = king + forward - 1; square <= king + forward + 1; square++) {
    if (square < 0 || square & 0x88) continue // off the board
    if (board[square]?.type === 'p' && board[square].color === color) count++
  }
  return count
}

// To checkmate a lone king, push it to the edge and bring your own king close.
function cornerKing(lonely, hunter) {
  const row = lonely >> 4
  const column = lonely & 7
  const fromMiddle = Math.max(3 - row, row - 4) + Math.max(3 - column, column - 4)
  const apart = Math.abs(row - (hunter >> 4)) + Math.abs(column - (hunter & 7))
  return fromMiddle * 20 + (14 - apart) * 8
}
