// How every board on the website looks.
import { PIECES } from '../components/pieces.jsx'

export const BOARD_LOOK = {
  pieces: PIECES,
  animationDurationInMs: 180,
  darkSquareStyle: { backgroundColor: 'var(--board-dark)' },
  lightSquareStyle: { backgroundColor: 'var(--board-light)' },
  darkSquareNotationStyle: { color: 'var(--board-dark-text)', fontWeight: 700 },
  lightSquareNotationStyle: { color: 'var(--board-light-text)', fontWeight: 700 },
}

// Right-click and drag draws an arrow. Shift and Ctrl change its color.
export const ARROWS = {
  color: 'var(--arrow)',
  secondaryColor: 'var(--arrow-shift)',
  tertiaryColor: 'var(--arrow-ctrl)',
  arrowLengthReducerDenominator: 8,
  sameTargetArrowLengthReducerDenominator: 4,
  arrowWidthDenominator: 5,
  activeArrowWidthMultiplier: 0.9,
  opacity: 0.85,
  activeOpacity: 0.6,
  arrowStartOffset: 0.3,
}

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
