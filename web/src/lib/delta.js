// Delta, the chess bot. Its brain has these parts:
//   notebook.js    remembers good moves from past games, and is checked first
//   brain.js       the bridge to the rest, which is written in Rust for speed. In the
//                  engine folder, eyes.rs judges a board and imagination.rs looks ahead
//   strength.js    makes it play worse on purpose, for the strength slider
//   weights.js     how much the eyes care about each thing. Evolving changes these
//   phoenix.bin    the neural network the eyes use. Trained by lab/trainer
import { loadBrain } from './brain.js'
import { gradePosition } from './grade-position.js'
import { chooseWeakly } from './strength.js'
import { THINK_MS } from './version.js'
import { ORIGINAL_WEIGHTS } from './weights.js'

export { DELTA_VERSION, THINK_MS } from './version.js'

const SHELVES = 2 ** 19 // room to remember 2 million positions

// A Delta that remembers what it worked out from one move to the next.
// `network: null` leaves out the neural network.
export async function createDelta(weights = ORIGINAL_WEIGHTS, { network, shelves = SHELVES } = {}) {
  const createBrain = await loadBrain()
  const brain = createBrain({ weights, network, shelves })
  return {
    // Thinks up a move for a position that isn't in the notebook. The answer also says
    // what Delta thought: see `think` in brain.js.
    chooseMove: (chess, thinkMs = THINK_MS) => brain.think(chess, { thinkMs, flexible: true, lucky: true }),
    // Plays below its best. See strength.js.
    chooseWeakly: (chess, level) => chooseWeakly(brain, chess, level),
    // Judges a position for a game review. See grade-position.js.
    grade: (fen, how) => gradePosition(brain, fen, how),
    // Thinks ahead during the opponent's turn. Call it again and it goes on where it stopped.
    // All that's kept for the next move is the memory.
    thinkAhead: (chess, thinkMs) => brain.think(chess, { thinkMs, goOn: true }),
    destroy: brain.destroy,
  }
}
