// A saved game as the page gets it: without Stockfish's verdict on every move, which only
// the notebook on the server needs, and which would make the list far too big to send.
export function summarize({ grades, ...record }) {
  if (!grades?.moves) return grades ? { ...record, grades } : record
  const { moves, ...rest } = grades
  return { ...record, grades: { ...rest, deltaMoves: moves.filter(({ by }) => by === 'delta').length } }
}
