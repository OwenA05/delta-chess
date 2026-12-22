// The champion Delta, as the website and the scripts both use it. It's saved in champion.json.
import { DELTA_VERSION } from './version.js'
import { ORIGINAL_WEIGHTS } from './weights.js'

const ORIGINAL = { generation: 0, weights: ORIGINAL_WEIGHTS, titleMatch: null, past: [] }

// Adds what isn't saved: a name for the game records, and a starting number for
// anything the eyes have learned to notice since this champion was crowned.
// `saved` is null if nobody has been crowned yet.
export function complete(saved) {
  const champion = saved ?? ORIGINAL
  return {
    ...champion,
    version: champion.generation ? `${DELTA_VERSION}-gen${champion.generation}` : DELTA_VERSION,
    weights: { ...ORIGINAL_WEIGHTS, ...champion.weights },
  }
}

// The champion after `old`. Earlier ones are kept in the file, in `past`.
export function crownNext({ generation, weights: oldWeights, titleMatch: oldMatch, past }, weights, titleMatch) {
  return complete({
    generation: generation + 1,
    crownedAt: new Date().toISOString(),
    weights,
    titleMatch,
    past: [...past, { generation, weights: oldWeights, titleMatch: oldMatch }],
  })
}
