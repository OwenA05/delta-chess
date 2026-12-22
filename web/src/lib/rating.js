// Decides how good each move was.
import { isEndgame, isSacrifice } from './sacrifice.js'

// `color` tints the board square, and `ring` is the brighter color of the icon.
export const RATINGS = {
  brilliant: { label: 'Brilliant', color: '#8b4dff', ring: '#b98aff', text: 'is brilliant' },
  great: { label: 'Great', color: '#2f86e0', ring: '#58b0ff', text: 'is a great move' },
  best: { label: 'Best', color: '#5aa52a', ring: '#7ed83f', text: 'is the best move' },
  excellent: { label: 'Excellent', color: '#5aa52a', ring: '#7ed83f', text: 'is excellent' },
  good: { label: 'Good', color: '#7c8a80', ring: '#b4c0b8', text: 'is good' },
  book: { label: 'Book', color: '#a8743a', ring: '#e0ad68', text: 'is a book move' },
  inaccuracy: { label: 'Inaccuracy', color: '#e0a000', ring: '#ffc02e', text: 'is an inaccuracy' },
  mistake: { label: 'Mistake', color: '#f07a1f', ring: '#ff9440', text: 'is a mistake' },
  blunder: { label: 'Blunder', color: '#e0322a', ring: '#ff6156', text: 'is a blunder' },
}

// White's chance of winning, 0 to 1. Uses Lichess's formula.
export function winChance(line) {
  if (line.mate !== undefined) return line.mate > 0 ? 1 : 0
  return 1 / (1 + Math.exp(-0.00368208 * line.cp))
}

export function formatScore(line) {
  if (line.over) return line.over
  if (line.mate !== undefined) return `${line.mate < 0 ? '-' : ''}M${Math.abs(line.mate)}`
  const pawns = (line.cp / 100).toFixed(1)
  return line.cp > 0 ? `+${pawns}` : pawns
}

export const isMate = (move) => move.san.endsWith('#')

// A brilliant move is a good sacrifice, following chess.com's description:
// https://www.chess.com/article/view/how-to-play-a-brilliant-move
function isBrilliant(move, previous, before, after, lossTo) {
  const chance = (line) => (move.color === 'w' ? winChance(line) : 1 - winChance(line))
  // The best line that doesn't start with this move.
  const other = before.find((line) => line.pv[0] !== move.lan)
  if (!other) return false
  if (chance(after[0]) < 0.45) return false // still in a bad position
  if (chance(other) > 0.85) return false // already winning without it
  // In an endgame it has to be the only good move.
  if (isEndgame(move.before) && lossTo(other) < 0.1) return false
  return isSacrifice(move, previous)
}

// `before` and `after` are the engine's lines for the positions around the move.
// `previous` is the opponent's move just before it.
export function rateMove(move, previous, before, after) {
  const side = move.color === 'w' ? 1 : -1
  const lossTo = (line) => Math.max(0, side * (winChance(before[0]) - winChance(line)))

  // Nothing beats checkmate, even if the engine picked a different one.
  const isBest = isMate(move) || move.lan === before[0].pv[0]
  const loss = isBest ? 0 : lossTo(after[0])
  if (loss < 0.02 && isBrilliant(move, previous, before, after, lossTo)) return { rating: 'brilliant', loss }

  if (isBest) {
    // "Great" means every other move would have been a real mistake.
    // Simply taking a piece back doesn't count.
    const recapture = move.captured && previous?.captured && previous.to === move.to
    const onlyMove = before[1] && lossTo(before[1]) >= 0.1
    return { rating: onlyMove && !recapture ? 'great' : 'best', loss: 0 }
  }

  // Cutoffs are the share of winning chances lost, as published by chess.com.
  if (loss < 0.02) return { rating: 'excellent', loss }
  if (loss < 0.05) return { rating: 'good', loss }
  if (loss < 0.1) return { rating: 'inaccuracy', loss }
  if (loss < 0.2) return { rating: 'mistake', loss }
  return { rating: 'blunder', loss }
}

// Average move quality, 0 to 100, using Lichess's per-move formula.
export function accuracy(losses) {
  if (!losses.length) return null
  const scores = losses.map((loss) =>
    Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss * 100) - 3.1669)),
  )
  return scores.reduce((sum, score) => sum + score, 0) / scores.length
}
