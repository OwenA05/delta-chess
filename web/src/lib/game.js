import { Chess } from 'chess.js'

// The time a player has left, from a comment like "[%clk 0:09:58.3]", as "9:58". Under ten
// seconds the tenths matter, so "0:04.2" keeps them.
function timeLeft(comment = '') {
  const [, hours, minutes, seconds, tenths = ''] = comment.match(/\[%clk (\d+):(\d\d):(\d\d)(\.\d)?/) ?? []
  if (!seconds) return null
  const long = Number(hours) > 0
  const short = !long && minutes === '00' && Number(seconds) < 10
  return `${long ? `${Number(hours)}:${minutes}` : Number(minutes)}:${seconds}${short ? tenths : ''}`
}

// What both clocks said after every move, starting before the first one, as { w, b }. Returns
// null if the game was saved without them.
function readClocks(chess, moves, headers) {
  const comments = new Map(chess.getComments().map(({ fen, comment }) => [fen, comment]))
  const times = moves.map((move) => timeLeft(comments.get(move.after)))
  if (!times.some(Boolean)) return null
  const [, start] = headers.TimeControl?.match(/^(?:\d+\/)?(\d+)/) ?? [] // like 600+5, or 40/7200 for the first 40 moves
  const first = (color) => {
    if (!start) return null
    const seconds = start / (headers[`${color}Berserk`] === 'true' ? 2 : 1) // half the time, on Lichess
    const two = (number) => String(Math.floor(number)).padStart(2, '0')
    return timeLeft(`[%clk ${Math.floor(seconds / 3600)}:${two((seconds % 3600) / 60)}:${two(seconds % 60)}]`)
  }
  const clocks = [{ w: first('White'), b: first('Black') }]
  moves.forEach(({ color }, i) => clocks.push({ ...clocks[i], [color]: times[i] ?? clocks[i][color] }))
  return clocks
}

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
    clocks: readClocks(chess, moves, headers),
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
