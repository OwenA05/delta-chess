// Judges one position, to grade the moves around it. The answers have the same form as
// Stockfish's in scripts/stockfish.js, so the rest of the grading can't tell them apart.
import { Chess } from 'chess.js'
import { scoreLine } from './thoughts.js'

// How many positions Delta checks. Counting them, and not the time, means the same game
// always gets the same review.
const BEST = 600_000 // to find the best move
const GLANCE = 1500 // for each other move, to see which are worth a proper look
const SECOND = 100_000 // for each of the likeliest second choices
const REPLY = 10_000 // for each move that follows the best one
const SECOND_CHOICES = 2
const LINE_LENGTH = 6

const name = ({ from, to, promotion = '' }) => from + to + promotion

// The score for the side that moves now. It has no score of its own with only one move.
function scoreOf(brain, chess, maxPositions) {
  const thought = brain.think(chess, { maxPositions })
  return thought.depth ? thought.score : scoreAfter(brain, chess, thought, maxPositions)
}

// The score for the side that plays `move`.
function scoreAfter(brain, chess, { from, to, promotion }, maxPositions) {
  chess.move({ from, to, promotion })
  let score
  if (chess.isCheckmate()) score = -100_000
  else if (chess.isDraw()) score = 0
  else score = scoreOf(brain, chess, maxPositions)
  chess.undo()
  // A checkmate is one step further away from here.
  if (Math.abs(score) > 99_000) score -= Math.sign(score)
  return -score
}

// What Delta expects to happen after its best move.
function expectedLine(brain, chess, first) {
  const line = []
  for (let move = first; move; ) {
    line.push(name(move))
    chess.move({ from: move.from, to: move.to, promotion: move.promotion })
    move = line.length < LINE_LENGTH && !chess.isGameOver() && brain.think(chess, { maxPositions: REPLY })
  }
  line.forEach(() => chess.undo())
  return line
}

// Compares only these moves, like ["e2e4", "d2d4"].
function compare(brain, chess, only) {
  const choices = chess.moves({ verbose: true }).filter((move) => only.includes(move.lan))
  return choices
    .map((move) => ({ move, score: scoreAfter(brain, chess, move, BEST) }))
    .sort((a, b) => b.score - a.score)
    .map(({ move, score }) => ({ ...scoreLine({ score }, chess.turn()), pv: expectedLine(brain, chess, move) }))
}

// Returns the best line and the second-best move, scored from White's side. With `only`, it
// compares those moves instead. `care` is how many times longer than usual to look.
export function gradePosition(brain, fen, { only, care = 1 } = {}) {
  brain.forget()
  const chess = new Chess(fen)
  if (only) return compare(brain, chess, only)
  const best = brain.think(chess, { maxPositions: BEST * care })
  const bestScore = best.depth ? best.score : scoreAfter(brain, chess, best, BEST)
  const lines = [{ ...scoreLine({ score: bestScore }, chess.turn()), pv: expectedLine(brain, chess, best) }]

  const [second] = chess
    .moves({ verbose: true })
    .filter((move) => move.lan !== lines[0].pv[0])
    .map((move) => ({ move, score: scoreAfter(brain, chess, move, GLANCE) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, SECOND_CHOICES)
    .map(({ move }) => ({ move, score: scoreAfter(brain, chess, move, SECOND * care) }))
    .sort((a, b) => b.score - a.score)
  if (second) {
    const score = Math.min(second.score, bestScore)
    lines.push({ ...scoreLine({ score }, chess.turn()), pv: [second.move.lan] })
  }
  return lines
}
