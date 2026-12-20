// Finds out whether a move really gives up a piece, by playing out the captures.
import { Chess } from 'chess.js'

// Pawns count as nothing here: a knight given up for two pawns is still a sacrifice.
// The king's huge value makes illegal captures look terrible, so nobody picks them.
const VALUES = { p: 0, n: 3, b: 3, r: 5, q: 9, k: 1000 }
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]
const STEPS = { n: JUMPS, b: DIAGONAL, r: STRAIGHT, q: [...STRAIGHT, ...DIAGONAL], k: [...STRAIGHT, ...DIAGONAL] }
const MAX_CAPTURES = 8

// 64 squares from a8 to h1, with letters like "P" for White and "p" for Black.
const readBoard = (fen) =>
  [...fen.split(' ')[0].replaceAll('/', '').replace(/\d/g, (empty) => '.'.repeat(empty))]

const isWhite = (piece) => piece < 'a'
const value = (piece) => VALUES[piece.toLowerCase()]

// Every way for one side to take a piece, the most valuable first.
function captures(board, white) {
  const found = []
  board.forEach((piece, from) => {
    if (piece === '.' || isWhite(piece) !== white) return
    const type = piece.toLowerCase()
    const slides = 'brq'.includes(type)
    const steps = type === 'p' ? [[1, white ? -1 : 1], [-1, white ? -1 : 1]] : STEPS[type]
    for (const [right, down] of steps) {
      let x = (from % 8) + right
      let y = (from >> 3) + down
      while (x >= 0 && x < 8 && y >= 0 && y < 8) {
        const target = board[y * 8 + x]
        if (target !== '.') {
          if (isWhite(target) !== white && value(target)) found.push({ from, to: y * 8 + x, won: value(target) })
          break
        }
        if (!slides) break
        x += right
        y += down
      }
    }
  })
  return found.sort((a, b) => b.won - a.won || value(board[a.from]) - value(board[b.from]))
}

// The points one side comes out ahead by after making this capture.
function outcome(board, white, { from, to, won }, low, high, left) {
  if (won >= VALUES.k) return won
  const next = [...board]
  next[to] = board[from]
  next[from] = '.'
  return won - bestCapture(next, !white, won - high, won - low, left - 1)
}

// The most points a side can win by capturing. It can also stop at any time, for 0.
function bestCapture(board, white, low, high, left) {
  let best = 0
  if (!left) return best
  for (const capture of captures(board, white)) {
    if (best >= high) break
    best = Math.max(best, outcome(board, white, capture, Math.max(low, best), high, left))
  }
  return best
}

// What the side to move could win by starting on each square, as { square: points }.
export function hanging(fen) {
  const board = readBoard(fen)
  const white = fen.split(' ')[1] === 'w'
  const wins = {}
  for (const capture of captures(board, white)) {
    const square = 'abcdefgh'[capture.to % 8] + (8 - (capture.to >> 3))
    wins[square] = Math.max(wins[square] ?? 0, outcome(board, white, capture, -Infinity, Infinity, MAX_CAPTURES))
  }
  return wins
}

// The most points this move lets the other side win, less what it took itself.
function offer(move, ignored = {}) {
  let most = 0
  for (const [square, won] of Object.entries(hanging(move.after))) {
    if (ignored[square] >= 2) continue
    // A pawn that becomes a queen and is taken was still only a pawn.
    const promoted = move.promotion && square === move.to ? VALUES[move.promotion] : 0
    most = Math.max(most, won - promoted)
  }
  return most - (move.captured ? VALUES[move.captured] : 0)
}

// True if the move gives up a piece, or a rook for a knight or bishop, by choice.
// `previous` is the opponent's move just before it.
function check(move, previous) {
  // A king running from check, with another piece left behind, was forked. That's no choice.
  if (move.piece === 'k' && new Chess(move.before).inCheck()) return false
  // Pieces the opponent could already have won last turn, but left alone, aren't news.
  const given = offer(move, previous && hanging(previous.before))
  if (given < 2) return false
  // If every other move loses about as much, the piece was lost anyway.
  return new Chess(move.before)
    .moves({ verbose: true })
    .some((other) => other.lan !== move.lan && given - Math.max(0, offer(other)) >= 2)
}

// Reviews are worked out again after every position the engine finishes.
const known = new WeakMap()

export function isSacrifice(move, previous) {
  if (!known.has(move)) known.set(move, check(move, previous))
  return known.get(move)
}

// Few enough pieces left to call it an endgame, counting everything but kings and pawns.
export const isEndgame = (fen) => fen.split(' ')[0].replace(/[^nbrq]/gi, '').length <= 6
