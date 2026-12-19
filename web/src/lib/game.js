import { Chess } from 'chess.js'

// Turns PGN text into players, moves, and the position after every move.
export function readGame(pgn) {
  const firstGame = pgn.trim().split(/\n\s*\n(?=\[Event )/)[0]
  const chess = new Chess()
  // Lichess can write two comments in a row, which chess.js can't read, so join them.
  chess.loadPgn(firstGame.replace(/\}\s*\{/g, ' '))

  const moves = chess.history({ verbose: true })
  if (!moves.length) throw new Error('No moves found in that PGN.')

  const headers = chess.getHeaders()
  const player = (color) => ({
    name: headers[color] && headers[color] !== '?' ? headers[color] : color,
    elo: /^\d+$/.test(headers[`${color}Elo`] ?? '') ? headers[`${color}Elo`] : null,
  })

  return {
    moves,
    fens: [moves[0].before, ...moves.map((move) => move.after)],
    white: player('White'),
    black: player('Black'),
    result: headers.Result ?? '*',
    // Repetition and the 50-move rule can't be seen from the last position alone.
    drawn: chess.isDraw(),
  }
}

// If the game ended in this position there is nothing for the engine to do.
export function finishedLines(fen) {
  const chess = new Chess(fen)
  if (chess.isCheckmate()) {
    const whiteWon = chess.turn() === 'b'
    return [{ mate: whiteWon ? 1 : -1, over: whiteWon ? '1-0' : '0-1', pv: [] }]
  }
  if (chess.isStalemate() || chess.isInsufficientMaterial()) return [{ cp: 0, over: '½-½', pv: [] }]
  return null
}

// Converts engine moves like "g1f3" into readable ones like "Nf3".
export function readableLine(fen, pv, limit = 6) {
  const chess = new Chess(fen)
  return pv.slice(0, limit).map((uci) =>
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }),
  )
}
