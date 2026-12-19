// Puts what Delta was thinking into words.
import { formatScore } from './rating.js'

const CHECKMATE = 100_000 // the same numbers as in imagination.rs
const ALMOST_MATE = CHECKMATE - 1000

// Delta scores from its own side. Everything on the website is from White's side.
export function scoreLine({ score }, color) {
  const sign = color === 'w' ? 1 : -1
  if (Math.abs(score) < ALMOST_MATE) return { cp: sign * score }
  const moves = Math.max(1, Math.ceil((CHECKMATE - Math.abs(score)) / 2))
  return { mate: sign * Math.sign(score) * moves }
}

// `thought` is an answer from Delta, and `color` the side it was choosing a move for.
export function describeThought(thought, color) {
  if (thought.depth === undefined && thought.score !== undefined) {
    return 'At this level it only takes a quick look, and sometimes slips up on purpose.'
  }
  if (thought.depth === undefined) return "This older Delta can't say what it was thinking."
  if (!thought.depth) return 'It was the only move, so there was nothing to think about.'
  const { mate } = scoreLine(thought, color)
  const turns = thought.depth === 1 ? '1 turn' : `${thought.depth} turns`
  const looked = `It looked ${turns} ahead, counting both sides, and checked ${thought.positions.toLocaleString()} positions.`
  if (mate) return `${mate > 0 === (color === 'w') ? 'It sees a forced checkmate!' : "It sees that it can't stop checkmate."} ${looked}`
  return looked
}

// Whether Delta knew who was winning.
export const hasScore = (thought) => thought?.score !== undefined && thought.depth !== 0

export const thoughtScore = (thought, color) => formatScore(scoreLine(thought, color))
