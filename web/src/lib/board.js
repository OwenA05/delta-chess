// How every board on the website looks.
import { PIECES } from '../components/pieces.jsx'

export const BOARD_LOOK = {
  pieces: PIECES,
  // Pieces jump instead of sliding for people who asked their computer for less motion.
  animationDurationInMs: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180,
  darkSquareStyle: { backgroundColor: 'var(--board-dark)' },
  lightSquareStyle: { backgroundColor: 'var(--board-light)' },
  darkSquareNotationStyle: { color: 'var(--board-dark-text)', fontWeight: 700 },
  lightSquareNotationStyle: { color: 'var(--board-light-text)', fontWeight: 700 },
}

// Right-click and drag draws an arrow, which shows once you let go. Shift and Ctrl change its
// color. Sizes are parts of a square: 4 is a quarter.
export const ARROWS = {
  color: 'var(--arrow)',
  secondaryColor: 'var(--arrow-shift)',
  tertiaryColor: 'var(--arrow-ctrl)',
  arrowWidthDenominator: 4,
  arrowLengthReducerDenominator: 5, // puts the tip on the middle of the square
  sameTargetArrowLengthReducerDenominator: 5, // the same, so aiming never moves other arrows
  arrowStartOffset: 0.3,
  opacity: 0.85,
  activeOpacity: 0, // hidden while you are still dragging
  activeArrowWidthMultiplier: 1,
}

export const BEST_ARROW = 'var(--best)' // the best move

// Draws one move like "e2e4", or nothing. Keep the answer between renders, otherwise the
// board redraws itself endlessly.
export const moveArrow = (move, color) =>
  move ? [{ startSquare: move.slice(0, 2), endSquare: move.slice(2, 4), color }] : []

export const PROMOTIONS = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }

// Marks the piece you picked up and the squares it can go to, as { square: style }.
export function pickedStyles(chess, picked) {
  if (!picked) return {}
  const styles = { [picked]: { backgroundColor: 'color-mix(in srgb, var(--picked) 60%, transparent)' } }
  for (const { to } of chess.moves({ square: picked, verbose: true })) {
    styles[to] = chess.get(to)
      ? { boxShadow: 'inset 0 0 0 5px color-mix(in srgb, var(--picked) 75%, transparent)' }
      : { backgroundImage: 'radial-gradient(color-mix(in srgb, var(--picked) 75%, transparent) 18%, transparent 20%)' }
  }
  return styles
}
