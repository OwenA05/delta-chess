// The bridge to Delta's brain, which is written in Rust (see ../../../engine) and built
// into delta.wasm with `npm run brain`.
//
// Rust and JavaScript can only hand each other numbers directly. Anything bigger is
// written into the brain's memory first.
import { WEIGHT_INFO } from './weights.js'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const PROMOTIONS = ' nbrq'
const ROOM = 16_384 // bytes set aside for each Delta's FENs, moves and answers

async function read(url) {
  if (url.protocol === 'file:') {
    // Running in Node, from the scripts folder.
    const { readFile } = await import(/* @vite-ignore */ 'node:fs/promises')
    return readFile(url)
  }
  const response = await fetch(url)
  if (!response.ok) throw new Error("Couldn't load Delta's brain.")
  return new Uint8Array(await response.arrayBuffer())
}

async function load(url) {
  const bytes = await read(url)
  const { instance } = await WebAssembly.instantiate(bytes, { page: { now: () => performance.now() } })
  return instance.exports
}

// Old Deltas have their own .wasm file. See scripts/opponents.
export const loadBrainFrom = (url) => load(url).then((rust) => makeBridge(rust))

let loading
export const loadBrain = () =>
  (loading ??= Promise.all([
    load(new URL('./delta.wasm', import.meta.url)),
    read(new URL('./phoenix.bin', import.meta.url)), // the neural network. Trained by lab/trainer
  ]).then(([rust, network]) => makeBridge(rust, network)))

const unpack = (text) =>
  new Int16Array(Uint8Array.from(atob(text), (character) => character.charCodeAt(0)).buffer)

// chess.js numbers squares from a8, 16 to a row. Rust numbers them from a1, 8 to a row.
const toRust = (square) => (7 - (square >> 4)) * 8 + (square & 7)
const squareName = (square) => 'abcdefgh'[square & 7] + ((square >> 3) + 1)

// An older Delta's network, ready to hand over. The numbers are big, so only unpack them once.
const ready = new WeakMap()
function prepare(network) {
  if (!network) return { hidden: 0, whole: 1, stages: 1, squared: false, look: new Int16Array(0), compare: new Float32Array(1) }
  if (!ready.has(network)) {
    // Older eyes have one set of numbers for the whole game, and don't square anything.
    const { hidden, whole, look, lookStart, compare, stages = 1, squared = false } = network
    const compareStart = [network.compareStart].flat()
    ready.set(network, {
      hidden,
      whole,
      stages,
      squared,
      look: Int16Array.from([...unpack(look), ...unpack(lookStart)]),
      compare: Float32Array.from([...compare, ...compareStart]),
    })
  }
  return ready.get(network)
}

function makeBridge(rust, ownNetwork) {
  // Copies a network into Rust's memory. It stays there, and every Delta shares it.
  const placed = new Map()
  const place = (network) => {
    if (!placed.has(network)) {
      const at = rust.reserve(network.byteLength)
      new Uint8Array(rust.memory.buffer).set(network, at)
      placed.set(network, at)
    }
    return placed.get(network)
  }

  // Runs `use` with some arrays copied into Rust's memory.
  const lend = (arrays, use) => {
    const places = arrays.map((array) => {
      const place = rust.reserve(array.byteLength)
      new Uint8Array(rust.memory.buffer).set(new Uint8Array(array.buffer, array.byteOffset, array.byteLength), place)
      return place
    })
    const result = use(...places)
    places.forEach((place, i) => rust.release(place, arrays[i].byteLength))
    return result
  }

  // Makes one Delta. `network` is null for the simple rules alone. `shelves` sets how
  // much it can remember: each one holds 4 positions and takes 64 bytes.
  return function createBrain({ weights, network = ownNetwork, shelves = 2 ** 18 }) {
    const rules = Int32Array.from(Object.keys(WEIGHT_INFO), (name) => weights[name])
    let brain
    if (rust.create.length === 4) {
      const bytes = network ?? new Uint8Array(0)
      const at = place(bytes)
      brain = lend([rules], (rulesAt) => rust.create(rulesAt, at, bytes.byteLength, shelves))
      if (!brain) throw new Error("Delta can't read that network.")
    } else {
      const { hidden, whole, stages, squared, look, compare } = prepare(network)
      brain = lend([rules, look, compare], (rulesAt, lookAt, compareAt) =>
        // The oldest brains don't know about stages or squaring.
        rust.create.length === 6
          ? rust.create(rulesAt, hidden, whole, lookAt, compareAt, shelves)
          : rust.create(rulesAt, hidden, whole, stages, squared, lookAt, compareAt, shelves),
      )
    }
    const room = rust.reserve(ROOM)
    const movesAt = room + 128

    // Gives Rust the whole game, because repeated positions matter. This reads
    // chess.js's internal history, since asking for it politely is very slow.
    const setUp = (chess) => {
      const fen = new TextEncoder().encode(chess.getHeaders().FEN ?? START)
      const history = chess._history
      if (fen.length > 128 || history.length * 2 > ROOM - 128) throw new Error('That game is too long for Delta.')
      new Uint8Array(rust.memory.buffer).set(fen, room)
      const moves = new Uint16Array(rust.memory.buffer, movesAt, history.length)
      history.forEach(({ move: { from, to, promotion } }, i) => {
        moves[i] = toRust(from) | (toRust(to) << 6) | (promotion ? PROMOTIONS.indexOf(promotion) << 12 : 0)
      })
      if (!rust.set_up(brain, room, fen.length, movesAt, history.length)) throw new Error("Delta can't read that game.")
    }

    return {
      // Thinks for `thinkMs`, or until it has looked at `maxPositions`, which is fairer when
      // two Deltas are being compared. With `flexible`, easy moves take less time and hard
      // ones more. `lucky` adds some luck in the opening, so games aren't all the same.
      // `goOn` goes on from where the last look at this board stopped. The oldest brains ignore it.
      think: (chess, { thinkMs = Infinity, maxPositions = 0xffffffff, flexible = false, lucky = false, goOn = false }) => {
        setUp(chess)
        const luck = lucky ? 1 + Math.floor(Math.random() * 0xfffffffe) : 0
        if (!rust.think(brain, room, thinkMs, maxPositions, flexible, luck, goOn)) {
          throw new Error('There are no moves to choose from.')
        }
        const [move, depth, score, positions] = new Int32Array(rust.memory.buffer, room, 4)
        return {
          from: squareName(move & 63),
          to: squareName((move >> 6) & 63),
          promotion: move >> 12 ? PROMOTIONS[move >> 12] : undefined,
          depth,
          score,
          positions,
        }
      },
      // The score for the side to move, without imagining anything. `settled` means the
      // simple rules know best, because someone has only a king left or it's a sure draw.
      look: (chess) => {
        setUp(chess)
        return { score: rust.look(brain), settled: Boolean(rust.is_settled(brain)) }
      },
      forget: () => rust.forget(brain),
      destroy: () => {
        rust.release(room, ROOM)
        rust.destroy(brain)
      },
    }
  }
}
