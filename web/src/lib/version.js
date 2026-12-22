// Small on purpose: the page imports these without loading Delta's brain, which
// only the workers need.

// Saved with every game, so you can tell which Delta played it. Change it
// whenever you change how Delta chooses moves.
export const DELTA_VERSION = 'falcon-1'

// How long Delta usually thinks about a move. Easy moves take less and hard ones up to
// two and a half times as long. More time means a stronger Delta.
export const THINK_MS = 1000
