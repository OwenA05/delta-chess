// Turns a Stockfish line into a puzzle: how far to play it, what it wins, and why.
import { Chess } from 'chess.js'
import { readableLine } from './game.js'
import { winChance } from './rating.js'
import { balance, findTactic } from './tactics.js'

const MOST = 5 // the most moves you have to find in one puzzle
export const GIVE_AWAY = 0.05 // how much winning chance another move can lose and still count
export const CHECK_DEPTH = 16 // how hard to look at a move that isn't the one in the line

const loud = (move) => Boolean(move && (move.captured || move.promotion || move.san.includes('+')))

// How many half-moves of `pv` the puzzle is, and what it wins. It plays on until you've won the
// most you can within five of your moves, and only stops when nothing is being taken or checked,
// so a trade is always finished. `atLeast` is how many half-moves have already been played, and
// `start` is how many points you were ahead by before it all began.
export function puzzleEnd(fen, pv, atLeast = 0, start = balance(fen, fen.split(' ')[1])) {
  const us = fen.split(' ')[1]
  const moves = readableLine(fen, pv, pv.length)
  let best = null
  for (let k = 1; k <= MOST && 2 * k - 1 <= moves.length; k++) {
    const plies = Math.min(2 * k, moves.length)
    if (plies < atLeast) continue
    const last = moves[plies - 1]
    if (last.color === us && new Chess(last.after).isCheckmate()) return { plies, mate: true, gain: 0 }
    if (plies < moves.length && k < MOST && loud(moves[plies])) continue
    const gain = balance(last.after, us) - start
    if (!best || gain > best.gain) best = { plies, mate: false, gain }
    if (plies >= moves.length) break
  }
  return best ?? { plies: Math.max(atLeast, Math.min(2, moves.length)), mate: false, gain: 0 }
}

// What a finished puzzle won, after any trade that was still going on. `pv` is how Stockfish
// would play on from `finalFen`.
export function settledGain(fen, finalFen, pv) {
  const us = fen.split(' ')[1]
  let after = finalFen
  for (const move of readableLine(finalFen, pv, pv.length)) {
    if (!loud(move)) break
    after = move.after
  }
  return balance(after, us) - balance(fen, us)
}

// The answers to "What did it win?", or null when it isn't a clear amount.
export const WINS = { pawn: 'A pawn', piece: 'A piece', rook: 'A rook', queen: 'A queen', mate: 'Mate' }
export function whatItWins({ mate, gain }) {
  if (mate) return 'mate'
  if (gain === 1) return 'pawn'
  if (gain === 3 || gain === 4) return 'piece'
  if (gain === 5 || gain === 6) return 'rook'
  if (gain >= 8) return 'queen'
  return null
}

// A score like "+2.1" or "M3", for the side that is solving.
export function scoreFor(color, line) {
  const sign = color === 'w' ? 1 : -1
  if (line.mate !== undefined) return `${sign * line.mate < 0 ? '-' : ''}M${Math.abs(line.mate)}`
  const pawns = (sign * line.cp) / 100
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`
}
export const chanceFor = (color, line) => (color === 'w' ? winChance(line) : 1 - winChance(line))

const HOW = {
  fork: 'sets up a fork',
  pin: 'uses a pin',
  skewer: 'uses a skewer',
  discovered: 'sets up a discovered attack',
  defender: 'takes away a defender',
  backrank: 'uses the weak back row',
  hanging: 'takes a loose piece',
  promotion: 'makes a new queen',
}
const AHEAD = { pawn: 'a pawn', piece: 'a piece', rook: 'a rook', queen: 'a queen' }

// One sentence on why your move was bad: what the other side's answer does to you.
export function explainMistake(san, fen, pv, end, start) {
  const [first] = readableLine(fen, pv, 1)
  if (end.mate) return end.plies === 1 ? `${san} allows checkmate with ${first.san}.` : `After ${san}, ${first.san} leads to checkmate in ${Math.ceil(end.plies / 2)}.`
  const won = whatItWins(end)
  const how = HOW[findTactic(fen, { pv: pv.slice(0, end.plies) }, start)]
  const behind = won ? `${AHEAD[won]} behind` : 'behind in material'
  return how ? `After ${san}, ${first.san} ${how}. You end up ${behind}.` : `After ${san}, ${first.san} leaves you ${behind}.`
}

// One sentence on why the line works. `line` is Stockfish's score for it.
export function explainPuzzle(fen, pv, end, line) {
  const color = fen.split(' ')[1]
  const [first] = readableLine(fen, pv, 1)
  if (end.mate) return `${first.san} leads to checkmate in ${Math.ceil(end.plies / 2)}.`
  const won = whatItWins(end)
  const how = HOW[findTactic(fen, { pv: pv.slice(0, end.plies) })]
  const start = how ? `${first.san} ${how}. You` : `After ${first.san}, you`
  if (won) return `${start} end up ${AHEAD[won]} ahead.`
  if (end.gain > 0) return `${start} come out ahead in material.`
  if (line.cp === undefined && line.mate === undefined) return `${first.san} was the best move.`
  const score = scoreFor(color, line)
  const chance = chanceFor(color, line)
  if (chance >= 0.85) return `${first.san} leaves you winning (${score}).`
  if (chance >= 0.6) return `Nothing is won yet, but ${first.san} leaves you ${chance >= 0.75 ? 'much ' : ''}better (${score}).`
  return `${first.san} is the only move that holds the position (${score}).`
}

// "5 minutes", "2 hours" or "3 days".
export function waitText(ms) {
  const minutes = Math.max(1, Math.ceil(ms / 60_000))
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'}`
  const days = Math.round(hours / 24)
  return `${days} ${days === 1 ? 'day' : 'days'}`
}
