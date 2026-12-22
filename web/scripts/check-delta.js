// Makes the current Delta and asks it for a move, to check that its brain (delta.wasm)
// and neural network still load and think.
import { Chess } from 'chess.js'
import { ORIGINAL_WEIGHTS } from '../src/lib/weights.js'
import { CURRENT_NAME, OPPONENTS } from './opponents/index.js'

const chooseMove = await OPPONENTS.original.create(ORIGINAL_WEIGHTS)
const chess = new Chess()
const move = await chooseMove(chess, 300)
if (!chess.moves({ verbose: true }).some(({ from, to }) => from === move.from && to === move.to)) {
  throw new Error(`${CURRENT_NAME} chose an illegal move: ${JSON.stringify(move)}`)
}
console.log(`${CURRENT_NAME} plays ${move.from}${move.to} (depth ${move.depth})`)
