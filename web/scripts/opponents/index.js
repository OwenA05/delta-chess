// The older Deltas, newest first. The number goes up with each new way of thinking. The
// names in quotes, like 'rust-1', are in saved games, so they never change.
// You can play them yourself, and so can the champion, with `npm run match`.
import { ORIGINAL_WEIGHTS } from '../../src/lib/weights.js'

// Loaded only when a Delta is made, so pages that just show the names stay small.
const createDelta = async (...args) => (await import('../../src/lib/delta.js')).createDelta(...args)

// `create(weights)` makes a player, given the champion's weights. A player is a function
// that takes a game and a thinking time, and returns a move.
const SHELVES = 2 ** 18 // less memory than in real games, because matches need many players

export const createChampion = async (weights) => (await createDelta(weights, { shelves: SHELVES })).chooseMove

// The Delta you normally play. Give it a new name when DELTA_VERSION changes.
export const CURRENT_NAME = 'Delta 8 Phoenix'

export const OPPONENTS = {
  'falcon-1': {
    label: 'Delta 7 Falcon',
    about: "The last one trained only on its own games. Its network is much smaller, and it doesn't look as far ahead.",
    create: async (weights) => (await import('./falcon-1/index.js')).createFalcon1(weights, SHELVES),
  },
  original: {
    label: 'Delta 7 Rookie',
    about: 'Falcon before any evolving. It still has the original hand-picked rule numbers.',
    create: async () => (await import('./falcon-1/index.js')).createFalcon1(ORIGINAL_WEIGHTS, SHELVES),
  },
  simple: {
    label: 'Delta 7 Blindfold',
    about: 'Falcon without its neural network. It looks ahead just as cleverly, but only has simple rules to judge a board.',
    create: async (weights) => (await import('./falcon-1/index.js')).createFalcon1(weights, SHELVES, null),
  },
  'stages-1': {
    label: 'Delta 6 Owl',
    about: 'It has the same eyes as Falcon, but its search wastes more time on hopeless moves.',
    create: async (weights) => (await import('./stages-1/index.js')).createStages1(weights, SHELVES),
  },
  'sharp-1': {
    label: 'Delta 5 Hawk',
    about: "It looks ahead as cleverly as Owl, but its eyes had less practice and don't tell openings from endgames.",
    create: async (weights) => (await import('./sharp-1/index.js')).createSharp1(weights, SHELVES),
  },
  'rust-1': {
    label: 'Delta 4 Rocket',
    about: "The first fast one, rewritten in Rust. It has the eyes Hawk started with, but doesn't look as far ahead.",
    create: async (weights) => (await import('./rust-1/index.js')).createRust1(weights, SHELVES),
  },
  'steady-1': {
    label: 'Delta 3 Tortoise',
    about: 'The last one before the Rust rewrite. It has a small network, and is about 20 times slower.',
    create: async (weights) => (await import('./steady-1/index.js')).createSteady1(weights),
  },
  'eyes-1': {
    label: 'Delta 2 Peek',
    about: "The first Delta that could see. It doesn't look ahead at all.",
    instant: true, // it has no use for thinking time
    create: async () => (await import('./eyes-1.js')).chooseMove,
  },
  random: {
    label: 'Delta 1 Dice',
    about: 'The very first Delta. Every move is random.',
    instant: true,
    create: async () => (chess) => {
      const moves = chess.moves({ verbose: true })
      return moves[Math.floor(Math.random() * moves.length)]
    },
  },
}
