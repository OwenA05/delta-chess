import { Chess } from 'chess.js'
import { levelName } from './levels.js'

const winFor = (color) => ({ w: '1-0', b: '0-1' })[color]
const other = (color) => (color === 'w' ? 'b' : 'w')

// How the game ended, or null if it's still going.
export function findEnding(chess, resignedColor = null) {
  if (resignedColor) return { result: winFor(other(resignedColor)), reason: 'resignation' }
  if (chess.isCheckmate()) return { result: winFor(other(chess.turn())), reason: 'checkmate' }
  if (chess.isStalemate()) return { result: '1/2-1/2', reason: 'stalemate' }
  if (chess.isInsufficientMaterial()) return { result: '1/2-1/2', reason: 'not enough pieces to win' }
  if (chess.isThreefoldRepetition()) return { result: '1/2-1/2', reason: 'repetition' }
  if (chess.isDraw()) return { result: '1/2-1/2', reason: 'the 50-move rule' }
  return null
}

// 'win', 'draw' or 'loss', from Delta's side.
export function deltaOutcome({ result, deltaColor }) {
  if (result === '1/2-1/2') return 'draw'
  return result === winFor(deltaColor) ? 'win' : 'loss'
}

// The form a finished game is saved in. `stockfishElo` is a level from levels.js, or null
// when a person played. `opening` is { name, moves } if the game started from one, where
// `moves` is how many were played for the players.
export function buildRecord({ started, label = '', deltaVersion, deltaColor, stockfishElo = null, level = null, remembered, opening = null, moves, ending }) {
  const opponent = stockfishElo ? `Stockfish (${levelName(stockfishElo)})` : 'You'
  const chess = new Chess()
  chess.setHeader('Event', stockfishElo ? 'Delta training game' : 'Game against Delta')
  chess.setHeader('Date', started.toISOString().slice(0, 10).replaceAll('-', '.'))
  chess.setHeader('White', deltaColor === 'w' ? 'Delta' : opponent)
  chess.setHeader('Black', deltaColor === 'w' ? opponent : 'Delta')
  chess.setHeader('Result', ending.result)
  if (opening) chess.setHeader('Opening', opening.name)
  moves.forEach((move) => chess.move(move))
  return {
    id: started.toISOString().replace(/[:.]/g, '-') + label,
    playedAt: started.toISOString(),
    deltaVersion,
    deltaColor,
    stockfishElo,
    level, // from strength.js, if Delta was playing below its best
    remembered, // how many of Delta's moves came from its notebook
    opening,
    result: ending.result,
    reason: ending.reason,
    pgn: chess.pgn(),
    grades: null,
  }
}
