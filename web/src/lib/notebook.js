// Delta's mistake notebook: what it learned from games Stockfish has graded.
//
// For every position in those games, it knows Stockfish's best move. If Delta ever
// reaches the same position again, it plays a move it knows is good instead of
// working it out from scratch, so it can't repeat the same mistake.

export const DELTA_GRADES = 'Delta' // who graded a game, when it wasn't Stockfish

// A move that was played counts as good if it lost less than this share of
// winning chances. Knowing a few good moves stops every game being the same.
const GOOD_ENOUGH = 0.02

// The same position can be reached at different points in a game, so leave the
// move counters off the end.
const positionKey = (fen) => fen.split(' ').slice(0, 4).join(' ')

// Returns a Map from each known position to a Set of good moves like "e2e4".
export function buildNotebook(games) {
  const notebook = new Map()
  for (const { grades } of games) addToNotebook(notebook, grades)
  return notebook
}

// Adds one graded game. Adding the same game twice changes nothing. Games that Delta graded
// itself are left out, because it can't learn from its own opinion.
export function addToNotebook(notebook, grades) {
  if (grades?.engine === DELTA_GRADES) return
  for (const { fen, move, bestMove, loss } of grades?.moves ?? []) {
    const key = positionKey(fen)
    if (!notebook.has(key)) notebook.set(key, new Set())
    const good = notebook.get(key)
    good.add(bestMove)
    if (loss < GOOD_ENOUGH) good.add(move)
  }
}

// The good moves the notebook knows for a position, like ["e2e4"].
export const goodMovesFor = (notebook, fen) => [...(notebook.get(positionKey(fen)) ?? [])]

// The move Delta remembers for this position, or null if it has to think. `goodMoves` is
// what the notebook knows here, like ["e2e4"]: see lookUp in archive.js.
export function recall(goodMoves, chess) {
  if (!goodMoves.length) return null
  const good = new Set(goodMoves)
  const moves = chess.moves({ verbose: true }).filter((move) => {
    if (!good.has(move.lan)) return false
    // The notebook doesn't know how this game got here, so it could walk into a
    // draw by repeating moves. Think for real when that might happen.
    const seen = chess.history({ verbose: true }).some(({ before }) => positionKey(before) === positionKey(move.after))
    return !seen
  })
  return moves.length ? moves[Math.floor(Math.random() * moves.length)] : null
}
