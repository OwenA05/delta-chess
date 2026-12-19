// Runs Delta's thinking away from the page. See thinker.js.
import { Chess } from 'chess.js'
import { createDelta } from './delta.js'

// While thinking ahead, stop this often to check whether the opponent has moved.
const SLICE_MS = 100
const LONGEST_AHEAD_MS = 30_000

let delta
let deltaKind
let latest = 0 // counts messages, so thinking ahead knows when it's out of date

const pause = () => new Promise((resolve) => setTimeout(resolve))

// An older Delta. These don't think ahead during your turn.
async function createOlder(name, weights) {
  const { OPPONENTS } = await import('../../scripts/opponents/index.js')
  return { chooseMove: await OPPONENTS[name].create(weights) }
}

async function answer({ id, start, moves, thinkMs, weights, opponent, level }, number) {
  // Different weights see positions differently, so old memories would be wrong.
  const kind = JSON.stringify([weights, opponent])
  if (kind !== deltaKind) {
    deltaKind = kind
    delta?.then((old) => old.destroy?.())
    delta = opponent ? createOlder(opponent, weights) : createDelta(weights)
  }
  const { chooseMove, chooseWeakly, thinkAhead } = await delta
  const chess = new Chess(start)
  moves.forEach((move) => chess.move(move))

  if (id !== undefined) {
    const move = level ? chooseWeakly(chess, level) : chooseMove(chess, thinkMs)
    const { san } = chess.move({ from: move.from, to: move.to, promotion: move.promotion })
    self.postMessage({ id, move: { ...move, san } })
    return
  }
  if (chess.isGameOver()) return
  for (let spent = 0; spent < LONGEST_AHEAD_MS && number === latest; spent += SLICE_MS) {
    thinkAhead(chess, SLICE_MS)
    await pause()
  }
}

self.onmessage = ({ data }) => {
  // Throwing from a timer makes it an error the page hears about.
  answer(data, ++latest).catch((error) =>
    setTimeout(() => {
      throw error
    }),
  )
}
