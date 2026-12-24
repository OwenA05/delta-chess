// Plays Delta against Stockfish, several games at once.
import { Chess } from 'chess.js'
import { Engine } from './stockfish.js'
import { recall } from '../src/lib/notebook.js'
import { STOCKFISH_OPENINGS } from '../src/lib/openings.js'
import { buildRecord, findEnding } from '../src/lib/record.js'
import { createThinker } from '../src/lib/thinker.js'

// Shorter than in games against you, so training gets through more games.
const DELTA_MS = 300
const STOCKFISH_MS = 100

const GAMES_AT_ONCE = Math.max(1, Math.min(6, Math.floor((navigator.hardwareConcurrency || 2) / 4)))

// `lookUp(fen)` asks Delta's notebook, which keeps learning during the run too.
// With `openingStarts`, games start from popular openings instead of the first move.
// Calls onGame(record) after each game and onDone(error) at the end.
// Returns a function that stops the run. Unfinished games are thrown away.
export function simulate({ games, stockfishElo, openingStarts, champion, lookUp, onGame, onDone }) {
  const running = new Set() // everything that must be shut down at the end
  let next = 0
  let stopped = false

  const stop = () => {
    stopped = true
    running.forEach((player) => player.stop())
    running.clear()
  }

  const playGame = async (number, delta, stockfish) => {
    const started = new Date()
    const deltaColor = number % 2 ? 'b' : 'w'
    // Two games in a row share an opening, with the colors swapped.
    const opening = openingStarts ? STOCKFISH_OPENINGS[Math.floor(number / 2) % STOCKFISH_OPENINGS.length] : null
    const chess = new Chess()
    opening?.moves.forEach((move) => chess.move(move))
    let remembered = 0
    let ending = null
    await stockfish.newGame()
    while (!ending) {
      if (chess.turn() === deltaColor) {
        const known = recall(await lookUp(chess.fen()), chess)
        if (known) remembered++
        chess.move(known ?? (await delta.choose(chess.history(), { thinkMs: DELTA_MS, weights: champion.weights })))
      } else {
        const moves = chess.history({ verbose: true }).map((move) => move.lan)
        chess.move(await stockfish.chooseMove(moves, STOCKFISH_MS))
      }
      ending = findEnding(chess)
    }
    return buildRecord({
      started,
      label: `-sim${number}`,
      deltaVersion: champion.version,
      deltaColor,
      stockfishElo,
      remembered,
      opening: opening && { name: opening.name, moves: opening.moves.length },
      moves: chess.history(),
      ending,
    })
  }

  const table = async () => {
    const delta = createThinker()
    const stockfish = new Engine()
    running.add(delta).add(stockfish)
    await stockfish.start({ level: stockfishElo })
    while (!stopped && next < games) {
      const record = await playGame(next++, delta, stockfish)
      if (!stopped) onGame(record)
    }
  }

  Promise.all(Array.from({ length: Math.min(GAMES_AT_ONCE, games) }, table)).then(
    () => {
      if (stopped) return
      stop()
      onDone(null)
    },
    (error) => {
      if (stopped) return
      stop()
      onDone(error)
    },
  )
  return stop
}
