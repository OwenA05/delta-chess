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
    return 'Quick look'
  }
  if (thought.depth === undefined) return null
  if (!thought.depth) return 'Only move'
  const { mate } = scoreLine(thought, color)
  const looked = `Depth ${thought.depth} · ${thought.positions.toLocaleString()} positions`
  if (mate) return `${mate > 0 === (color === 'w') ? 'Sees checkmate!' : 'Sees it gets mated'} · ${looked}`
  return looked
}

// Whether Delta knew who was winning.
export const hasScore = (thought) => thought?.score !== undefined && thought.depth !== 0

export const thoughtScore = (thought, color) => formatScore(scoreLine(thought, color))
