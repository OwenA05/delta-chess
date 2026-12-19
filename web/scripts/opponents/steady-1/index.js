// An old Delta, kept so new versions have something to beat. Don't change it.
// It had all the same ideas as the Rust one, but its brain was written in JavaScript.
import { createEyes } from './eyes.js'
import { createMemory, think } from './imagination.js'

export function createSteady1(weights) {
  const evaluate = createEyes(weights)
  const memory = createMemory()
  return (chess, thinkMs) => {
    const { from, to, promotion } = think(chess, { evaluate, memory, thinkMs, flexible: true })
    return { from, to, promotion }
  }
}
