// Delta's learned eyes: a small neural network that corrects what the 19 hand-made
// numbers in weights.js get wrong. Stockfish's grades taught it. See ../../../train_eyes.py.

// Where each kind of piece sits in the network's inputs: 64 places per kind.
const PLACE = {
  w: { p: 0, n: 64, b: 128, r: 192, q: 256, k: 320 },
  b: { p: 384, n: 448, b: 512, r: 576, q: 640, k: 704 },
}

const unpack = (text) =>
  new Int16Array(Uint8Array.from(atob(text), (character) => character.charCodeAt(0)).buffer)

// Returns correct(chess): how much to add to the score, for the side to move.
export function createLearnedEyes({ hidden, whole, look, lookStart, compare, compareStart }) {
  const lookWeights = unpack(look)
  const compareWeights = Float64Array.from(compare, (number) => number / whole)

  // What the network sees from each side. Imagining a move changes only a few squares,
  // so it's much quicker to update these than to look at the whole board again.
  const whiteSees = Int32Array.from(unpack(lookStart))
  const blackSees = Int32Array.from(whiteSees)
  const lastBoard = new Array(128).fill(undefined) // the board they were worked out for

  const change = ({ color, type }, slot, sign) => {
    const square = (slot >> 4) * 8 + (slot & 7)
    let fromWhite = (PLACE[color][type] + square) * hidden
    // Black sees the board turned over, with the colors swapped.
    let fromBlack = (PLACE[color === 'w' ? 'b' : 'w'][type] + (square ^ 56)) * hidden
    for (let i = 0; i < hidden; i++) {
      whiteSees[i] += sign * lookWeights[fromWhite++]
      blackSees[i] += sign * lookWeights[fromBlack++]
    }
  }

  return function correct(chess) {
    const board = chess._board
    for (let slot = 0; slot < 120; slot++) {
      if (slot & 8) slot += 8 // the unused half of each row
      const now = board[slot]
      const before = lastBoard[slot]
      if (now === before) continue
      lastBoard[slot] = now
      if (now && before && now.type === before.type && now.color === before.color) continue
      if (before) change(before, slot, -1)
      if (now) change(now, slot, 1)
    }

    const whiteToMove = chess._turn === 'w'
    const mine = whiteToMove ? whiteSees : blackSees
    const theirs = whiteToMove ? blackSees : whiteSees
    let score = compareStart
    for (let i = 0; i < hidden; i++) {
      const a = mine[i]
      const b = theirs[i]
      if (a > 0) score += (a < whole ? a : whole) * compareWeights[i]
      if (b > 0) score += (b < whole ? b : whole) * compareWeights[hidden + i]
    }
    return score
  }
}
