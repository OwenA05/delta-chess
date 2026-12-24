// An old Delta, kept so new versions have something to beat. Don't change it.
// It learned from its own games, and corrected simple rules instead of judging boards by itself.
import { loadBrainFrom } from '../../../src/lib/brain.js'
import learnedEyes from './learned-eyes.json' with { type: 'json' }

// `network: null` leaves out the neural network.
export async function createFalcon1(weights, shelves, network = learnedEyes) {
  const createBrain = await loadBrainFrom(new URL('./delta.wasm', import.meta.url))
  const brain = createBrain({ weights, network, shelves })
  return (chess, thinkMs) => brain.think(chess, { thinkMs, flexible: true, lucky: true })
}
