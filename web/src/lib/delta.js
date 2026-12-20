// Delta, the chess bot. Its brain has these parts:
//   notebook.js    remembers good moves from past games, and is checked first
//   brain.js       the bridge to the rest, which is written in Rust for speed. In the
//                  engine folder, eyes.rs judges a board and imagination.rs looks ahead
//   strength.js    makes it play worse on purpose, for the strength slider
//   weights.js     how much the eyes care about each thing. Evolving changes these
//   learned-eyes.json  the neural network that corrects the eyes. See train_eyes.py
import { loadBrain } from './brain.js'
import { reviewPosition } from './delta-review.js'
import { chooseWeakly } from './strength.js'
import { ORIGINAL_WEIGHTS } from './weights.js'

// Saved with every game, so you can tell which Delta played it. Change it
// whenever you change how Delta chooses moves.
export const DELTA_VERSION = 'falcon-1'

// How long Delta usually thinks about a move. Easy moves take less and hard ones up to
// two and a half times as long. More time means a stronger Delta.
export const THINK_MS = 1000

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
    // Judges a position for a game review. See delta-review.js.
    review: (fen) => reviewPosition(brain, fen),
    // Thinks ahead during the opponent's turn. All that's kept is the memory.
    thinkAhead: (chess, thinkMs) => {
      brain.think(chess, { thinkMs })
    },
    destroy: brain.destroy,
  }
}
