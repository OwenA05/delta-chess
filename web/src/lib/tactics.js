// Names the tactic in a line of moves, such as a fork or a pin. It looks at what the first few
// moves attack, and then checks that the line really wins something that way.
import { Chess } from 'chess.js'
import { readableLine } from './game.js'
import { hanging } from './sacrifice.js'

const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
const DEPTH = 10 // how many moves of the line to count pieces over
const SOON = 3 // how many of the attacker's moves a tactic can take to start
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
const RAYS = { r: STRAIGHT, b: DIAGONAL, q: [...STRAIGHT, ...DIAGONAL] }

const other = (color) => (color === 'w' ? 'b' : 'w')
const place = (square) => [square.charCodeAt(0) - 97, Number(square[1]) - 1]
const nameOf = (x, y) => (x >= 0 && x < 8 && y >= 0 && y < 8 ? 'abcdefgh'[x] + (y + 1) : null)
const pieces = (chess, color) => chess.board().flat().filter((piece) => piece?.color === color)

// How many points a side is ahead by, counting pieces.
export function balance(fen, color) {
  let total = 0
  for (const letter of fen.split(' ')[0]) {
    const value = VALUES[letter.toLowerCase()]
    if (value) total += (letter < 'a') === (color === 'w') ? value : -value
  }
  return total
}

// The first two pieces a rook, bishop or queen looks at in each direction.
function rays(chess, from) {
  const piece = chess.get(from)
  return (RAYS[piece?.type] ?? []).flatMap(([right, up]) => {
    const seen = []
    let [x, y] = place(from)
    for (let square; seen.length < 2 && (square = nameOf((x += right), (y += up))); ) {
      const found = chess.get(square)
      if (found) seen.push({ square, ...found })
    }
    return seen.length === 2 ? [seen] : []
  })
}

// Squares where `color` has a piece that can't leave without putting its king in check.
const pinned = (chess, color) =>
  new Set(
    pieces(chess, other(color))
      .flatMap(({ square }) => rays(chess, square))
      .filter(([front, back]) => front.color === color && back.color === color && back.type === 'k')
      .map(([front]) => front.square),
  )

// The points won by the end of the line, stopping before any half-finished trade.
function gain(moves, color, start) {
  let end = Math.min(moves.length, DEPTH)
  // A short line already stops where the engine was done.
  for (let i = end; i > 1 && moves.length >= DEPTH; i--) {
    if (!moves[i - 1].captured && !moves[i]?.captured) {
      end = i
      break
    }
  }
  return balance(moves[end - 1].after, color) - start
}

function isBackRank(chess) {
  const color = chess.turn() // the side that was mated
  const king = chess.findPiece({ type: 'k', color })[0]
  const [x, y] = place(king)
  if (y !== (color === 'w' ? 0 : 7)) return false
  const along = chess.attackers(king, other(color)).some((square) => square[1] === king[1] && 'rq'.includes(chess.get(square).type))
  const front = [-1, 0, 1].map((step) => nameOf(x + step, y + (color === 'w' ? 1 : -1))).filter(Boolean)
  return along && front.filter((square) => chess.get(square)?.color === color).length >= Math.min(2, front.length)
}

// Which tactic one move starts, given the attacker's next moves in the line.
function startedBy(move, later) {
  const us = move.color
  const them = other(us)
  const before = new Chess(move.before)
  const after = new Chess(move.after)
  const taken = (from, square) => later.some((next) => next.captured && next.to === square && (!from || next.from === from))
  const mine = VALUES[after.get(move.to).type]
  const targets = pieces(after, them)

  const forked = targets.filter(
    ({ square, type }) =>
      after.attackers(square, us).includes(move.to) &&
      (type === 'k' || VALUES[type] > mine || (VALUES[type] >= 3 && !after.isAttacked(square, them))),
  )
  if (forked.length > 1 && forked.some(({ square }) => taken(move.to, square))) return 'fork'

  for (const [front, back] of rays(after, move.to)) {
    if (front.color !== them || back.color !== them) continue
    if (VALUES[front.type] > VALUES[back.type] && VALUES[back.type] >= 3 && taken(move.to, back.square)) return 'skewer'
    if (VALUES[back.type] > VALUES[front.type] && VALUES[front.type] >= 3 && taken(null, front.square)) return 'pin'
  }

  // Another piece attacks something now that this one is out of the way.
  for (const { square, type } of targets) {
    if (type !== 'k' && VALUES[type] < 3) continue
    const old = before.attackers(square, us)
    const uncovered = after.attackers(square, us).filter((from) => from !== move.to && !old.includes(from))
    if (uncovered.some((from) => RAYS[after.get(from).type] && (type === 'k' || taken(from, square)))) return 'discovered'
  }

  const stuck = pinned(after, them)
  if (stuck.size) {
    // Taking something its defender can't take back, or piling up on the pinned piece.
    const guards = after.attackers(move.to, them)
    if (move.captured && guards.some((from) => stuck.has(from)) && !after.moves({ verbose: true }).some((reply) => reply.to === move.to)) return 'pin'
    if ([...stuck].some((square) => VALUES[after.get(square).type] >= 3 && taken(null, square) && after.attackers(square, us).includes(move.to))) return 'pin'
  }

  // Taking a piece that was guarding another one.
  if (move.captured && later.some((next) => next.captured && next.from !== move.to && next.to !== move.to && VALUES[next.captured] >= 3 && before.attackers(next.to, them).includes(move.to))) {
    return 'defender'
  }
  return move.promotion ? 'promotion' : null
}

// `line` is the engine's line for the position, and the side to move is the one attacking.
// `start` is how many points it was ahead by before all this. Returns the tactic's name from
// TACTICS, or null if nothing is won.
export function findTactic(fen, line, start = balance(fen, fen.split(' ')[1])) {
  const us = fen.split(' ')[1]
  const moves = readableLine(fen, line.pv, 12)
  if (!moves.length) return null
  if (line.mate !== undefined && line.mate > 0 === (us === 'w')) {
    const end = new Chess(moves.at(-1).after)
    return end.isCheckmate() && isBackRank(end) ? 'backrank' : 'mate'
  }
  const won = gain(moves, us, start)
  if (won < 2) return won === 1 ? 'pawn' : null
  // A loose piece is only the answer if taking it explains everything that's won.
  const [first] = moves
  const free = (first.captured && first.captured !== 'p' && hanging(fen)[first.to]) || 0
  if (free >= 2 && free >= won - 1) return 'hanging'
  const ours = moves.filter((move) => move.color === us)
  for (let i = 0; i < Math.min(SOON, ours.length); i++) {
    const tactic = startedBy(ours[i], ours.slice(i + 1, i + 3))
    if (tactic) return tactic
  }
  return free >= 2 ? 'hanging' : 'combination'
}

// What each one is called when you missed it, and when you let the other side do it.
export const TACTICS = {
  hanging: { name: 'Free pieces', missed: 'Missed free pieces', allowed: 'Hanging pieces', tip: 'Before you move, check which pieces are not protected, yours and theirs.' },
  fork: { name: 'Forks', missed: 'Missed forks', allowed: 'Forked', tip: 'A fork is one piece attacking two things at once. Knights, pawns and queens do it most.' },
  pin: { name: 'Pins', missed: 'Missed pins', allowed: 'Pinned', tip: 'A pinned piece stands in front of something worth more, so it can hardly move.' },
  skewer: { name: 'Skewers', missed: 'Missed skewers', allowed: 'Skewered', tip: 'A skewer attacks a big piece, and takes the one behind it when it moves away.' },
  discovered: { name: 'Discovered attacks', missed: 'Missed discovered attacks', allowed: 'Hit by discovered attacks', tip: 'One piece moves away, and the piece behind it attacks. Watch pieces lined up with your king and queen.' },
  defender: { name: 'Taken defenders', missed: 'Missed taking a defender', allowed: 'Lost defenders', tip: 'If one piece guards another, taking the guard wins the other one.' },
  backrank: { name: 'Back-rank mates', missed: 'Missed back-rank mates', allowed: 'Back-rank mated', tip: 'A king stuck behind its own pawns can be mated along the last row. Give it an escape square.' },
  mate: { name: 'Checkmates', missed: 'Missed checkmates', allowed: 'Checkmated', tip: 'Look at every check first, for you and for the other side.' },
  promotion: { name: 'New queens', missed: 'Missed promotions', allowed: 'Pawns let through', tip: 'Count the moves a pawn needs, and stop it early or push it in time.' },
  combination: { name: 'Long tactics', missed: 'Missed long tactics', allowed: 'Hit by long tactics', tip: 'These take several moves. Look at checks, captures and threats, in that order.' },
  pawn: { name: 'Free pawns', missed: 'Missed free pawns', allowed: 'Hanging pawns', tip: 'One pawn is often enough to win. Count who attacks each pawn, and who guards it.' },
  pawnending: { name: 'Pawn endings', missed: 'Pawn endings', allowed: 'Pawn endings', tip: 'With only kings and pawns left, one wrong step can decide the game. Bring your king up, and count the pawn races.' },
  quiet: { name: 'Other', missed: 'Better quiet moves', allowed: 'Better quiet moves', tip: 'Nothing was won right away, but the position got worse.' },
}
