// The numbers behind Delta's eyes: how much it cares about each thing.
// All are in hundredths of a pawn. A pawn itself is always worth 100.
//
// `start` is the original, hand-picked number. The ones that start at 0 are things
// the original Delta ignores. `step` is how far a variant usually strays from its
// parent, and no number may leave `min` to `max`.
export const WEIGHT_INFO = {
  knight: { label: 'Knight', start: 320, step: 20, min: 200, max: 450 },
  bishop: { label: 'Bishop', start: 330, step: 20, min: 200, max: 450 },
  rook: { label: 'Rook', start: 500, step: 25, min: 350, max: 700 },
  queen: { label: 'Queen', start: 900, step: 45, min: 700, max: 1300 },
  pawnMarch: { label: 'Pawns moving forward', start: 4, step: 2, min: 0, max: 20 },
  centerPawn: { label: 'Middle pawns moving forward', start: 6, step: 2, min: 0, max: 20 },
  knightCenter: { label: 'Knight near the middle', start: 15, step: 4, min: 0, max: 40 },
  bishopCenter: { label: 'Bishop near the middle', start: 8, step: 3, min: 0, max: 30 },
  queenCenter: { label: 'Queen near the middle', start: 2, step: 2, min: 0, max: 20 },
  rookSeventh: { label: 'Rook on the seventh row', start: 20, step: 8, min: 0, max: 80 },
  rookCenter: { label: 'Rook on a middle column', start: 2, step: 2, min: 0, max: 20 },
  kingCorner: { label: 'King tucked in a corner', start: 30, step: 10, min: 0, max: 100 },
  kingStray: { label: 'Keeping the king home', start: 15, step: 5, min: 0, max: 50 },
  kingCenter: { label: 'King in the middle, queens gone', start: 10, step: 4, min: 0, max: 40 },
  bishopPair: { label: 'Having both bishops', start: 0, step: 20, min: 0, max: 100 },
  passedPawn: { label: 'Pawn with a clear run', start: 0, step: 8, min: 0, max: 50 },
  doubledPawn: { label: 'Avoiding stacked pawns', start: 0, step: 10, min: 0, max: 60 },
  openRook: { label: 'Rook on an open column', start: 0, step: 12, min: 0, max: 70 },
  kingShield: { label: 'Pawns guarding the king', start: 0, step: 8, min: 0, max: 50 },
}

export const ORIGINAL_WEIGHTS = Object.fromEntries(
  Object.entries(WEIGHT_INFO).map(([name, { start }]) => [name, start]),
)

// A random number that's usually near 0 and rarely beyond 2 or -2.
const wobble = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())

// A slightly different copy: about half the numbers change.
export function makeVariant(parent) {
  return Object.fromEntries(
    Object.entries(WEIGHT_INFO).map(([name, { step, min, max }]) => {
      if (Math.random() < 0.5) return [name, parent[name]]
      return [name, Math.max(min, Math.min(max, Math.round(parent[name] + wobble() * step)))]
    }),
  )
}
