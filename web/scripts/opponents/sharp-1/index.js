// An old Delta, kept so new versions have something to beat. Don't change it.
// It looked just as far ahead as the one after it, but judged every stage of the game the same way.
import { loadBrainFrom } from '../../../src/lib/brain.js'
import network from './learned-eyes.json' with { type: 'json' }

export async function createSharp1(weights, shelves) {
  const createBrain = await loadBrainFrom(new URL('./delta.wasm', import.meta.url))
  const brain = createBrain({ weights, network, shelves })
  return (chess, thinkMs) => brain.think(chess, { thinkMs, flexible: true, lucky: true })
}
