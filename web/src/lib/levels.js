// How strong Stockfish can be when it plays Delta. A level is saved with every game.

// Nothing held back. Every other level is an Elo that Stockfish weakens itself to.
export const FULL_STRENGTH = 'full'

// 1320 and 3190 are the lowest and highest Elo Stockfish can aim for.
export const LEVELS = [1320, 1500, 1700, 1900, 2100, 2400, 2800, 3000, 3190, FULL_STRENGTH]

export const levelName = (level) => (level === FULL_STRENGTH ? 'full strength' : String(level))
