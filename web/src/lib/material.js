// What each side has taken, and who is ahead on points.
const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const ORDER = 'pnbrq'

// Returns { w, b }, each with `taken` (pieces of the other color, cheapest first) and
// `lead`, the points that side is ahead by, or 0. Give `moves` if `chess` was set up from a
// position and doesn't know how the game got there.
export function material(chess, moves = chess.history({ verbose: true })) {
  const taken = { w: [], b: [] }
  for (const { color, captured } of moves) if (captured) taken[color].push(captured)

  // Counted from the board and not from what was taken, because pawns can become queens.
  let white = 0
  for (const piece of chess.board().flat()) if (piece) white += piece.color === 'w' ? VALUES[piece.type] : -VALUES[piece.type]

  const side = (color, lead) => ({
    taken: taken[color].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)),
    lead: Math.max(0, lead),
  })
  return { w: side('w', white), b: side('b', -white) }
}
