// Decides how good each move was.

export const RATINGS = {
  great: { label: 'Great', icon: '!', color: '#5b8bb0', text: 'is a great move' },
  best: { label: 'Best', icon: '★', color: '#6f9f3c', text: 'is the best move' },
  excellent: { label: 'Excellent', icon: '✓', color: '#6f9f3c', text: 'is excellent' },
  good: { label: 'Good', icon: '✓', color: '#7d9b76', text: 'is good' },
  inaccuracy: { label: 'Inaccuracy', icon: '?!', color: '#d9a520', text: 'is an inaccuracy' },
  mistake: { label: 'Mistake', icon: '?', color: '#e07b34', text: 'is a mistake' },
  blunder: { label: 'Blunder', icon: '??', color: '#d1453b', text: 'is a blunder' },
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

// `before` and `after` are the engine's lines for the positions around the move.
// `previous` is the opponent's move just before it.
export function rateMove(move, previous, before, after) {
  const side = move.color === 'w' ? 1 : -1
  const lossTo = (line) => Math.max(0, side * (winChance(before[0]) - winChance(line)))

  if (move.lan === before[0].pv[0]) {
    // "Great" means every other move would have been a real mistake.
    // Simply taking a piece back doesn't count.
    const recapture = move.captured && previous?.captured && previous.to === move.to
    const onlyMove = before[1] && lossTo(before[1]) >= 0.1
    return { rating: onlyMove && !recapture ? 'great' : 'best', loss: 0 }
  }

  // Cutoffs are the share of winning chances lost, as published by chess.com.
  const loss = lossTo(after[0])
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
