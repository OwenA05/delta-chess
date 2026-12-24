// Makes the lessons that Delta's learned eyes are trained on (step 1 of 2).
//   npm run lessons              2 million positions
//   npm run lessons -- 500000    half a million
//
// They're added to the lessons you already have, in lessons/positions.bin. Press Ctrl+C to
// stop early and keep the ones made so far.
//
// Delta plays quick, slightly clumsy games against itself, some of them starting from
// positions in your saved games. Full-strength Stockfish then says who's winning in
// each position. Then, in the main folder, `uv run train_eyes.py` trains
// the network. This made the networks up to Delta 7 Falcon; newer ones come from lab/trainer.
import { spawn } from 'node:child_process'
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, truncateSync } from 'node:fs'
import { availableParallelism, freemem } from 'node:os'
import { delimiter } from 'node:path'
import { createInterface } from 'node:readline'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { Chess } from 'chess.js'
import { loadBrain } from '../src/lib/brain.js'
import { ORIGINAL_WEIGHTS } from '../src/lib/weights.js'
import { LESSON_BYTES } from './lesson-size.js'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))
const STOCKFISH = process.env.STOCKFISH ?? 'stockfish'
// `npm run` puts the website's slow browser Stockfish first in line. Skip it, so
// "stockfish" means the real one that's installed on this computer.
const PATH = process.env.PATH.split(delimiter).filter((folder) => !folder.includes('node_modules')).join(delimiter)
const GRADE_POSITIONS = 3000 // how many positions Stockfish looks at per grade
const PLAY_POSITIONS = 1000 // how many Delta looks at per move. Speed matters more than quality here
const CLUMSY = 0.1 // how often a move is random, so there are all sorts of positions
const FROM_SAVED_GAME = 0.2 // how many games start from a position in a saved game
const LONGEST_GAME = 160
const DECIDED = 2000 // once a side is this far ahead, start a new game
const CHECKMATE = 10_000

// Each helper is a Delta plus a Stockfish. Only use half of the memory that's free, so
// this can't push your other programs out.
const HELPER_MEMORY = 400_000_000
const HELPERS = Number(process.env.HELPERS) || Math.max(1, Math.min(availableParallelism() - 2, Math.floor(freemem() / 2 / HELPER_MEMORY)))

const PIECES = 'pnbrqk'

// Writes one lesson. lesson-size.js explains the layout.
function write(buffer, at, chess, stockfishScore, deltaScore) {
  for (let square = 0; square < 64; square++) {
    const piece = chess._board[(square >> 3) * 16 + (square & 7)]
    buffer[at + square] = piece ? 1 + PIECES.indexOf(piece.type) + (piece.color === 'w' ? 0 : 6) : 0
  }
  buffer[at + 64] = chess.turn() === 'w' ? 0 : 1
  buffer.writeInt16LE(stockfishScore, at + 66)
  buffer.writeInt16LE(Math.max(-CHECKMATE, Math.min(CHECKMATE, Math.round(deltaScore))), at + 68)
}

const randomFrom = (list) => list[Math.floor(Math.random() * list.length)]

function startStockfish() {
  // Detached, so Ctrl+C reaches only this script, which then saves the lessons.
  const stockfish = spawn(STOCKFISH, { env: { ...process.env, PATH }, detached: true })
  const tell = (line) => stockfish.stdin.write(`${line}\n`)
  let score = 0
  let answer
  let fail
  stockfish.on('error', () => fail?.(new Error(`Couldn't start Stockfish ("${STOCKFISH}").`)))
  createInterface({ input: stockfish.stdout }).on('line', (line) => {
    const found = line.match(/ score (cp|mate) (-?\d+)/)
    if (found) score = found[1] === 'cp' ? Number(found[2]) : Number(found[2]) > 0 ? CHECKMATE : -CHECKMATE
    if (line.startsWith('bestmove')) answer({ score, move: line.split(' ')[1] })
  })
  tell('setoption name Hash value 8')
  return (fen) =>
    new Promise((resolve, reject) => {
      answer = resolve
      fail = reject
      tell(`position fen ${fen}`)
      tell(`go nodes ${GRADE_POSITIONS}`)
    })
}

async function work({ weights, starts }) {
  const createBrain = await loadBrain()
  const delta = createBrain({ weights, shelves: 2 ** 14 })
  const simple = createBrain({ weights, network: null, shelves: 1 }) // training teaches the network to correct these
  const grade = startStockfish()
  const batch = Buffer.alloc(LESSON_BYTES * 500)
  let filled = 0

  // Returns Stockfish's score, or 0 for a position that can't be a lesson.
  const learnFrom = async (chess) => {
    if (chess.isCheck() || chess.isGameOver()) return 0
    const { score: simpleScore, settled } = simple.look(chess)
    if (settled) return 0
    const { score, move } = await grade(chess.fen())
    // In the middle of a trade the board can't show who's winning. Imagination
    // finishes trades before it asks the eyes, so leave those positions out.
    if (move.length > 4 || chess.get(move.slice(2, 4))) return score
    write(batch, filled, chess, Math.max(-CHECKMATE, Math.min(CHECKMATE, score)), simpleScore)
    filled += LESSON_BYTES
    if (filled === batch.length) {
      parentPort.postMessage(Buffer.from(batch))
      filled = 0
    }
    return score
  }

  while (true) {
    const chess = new Chess()
    if (starts.length && Math.random() < FROM_SAVED_GAME) chess.load(randomFrom(starts))
    const clumsyStart = 2 + Math.floor(Math.random() * 8)
    for (let i = 0; i < LONGEST_GAME && !chess.isGameOver(); i++) {
      const moves = chess.moves()
      if (i < clumsyStart || Math.random() < CLUMSY) chess.move(randomFrom(moves))
      else {
        const { from, to, promotion } = delta.think(chess, { maxPositions: PLAY_POSITIONS })
        chess.move({ from, to, promotion })
      }
      if (i < clumsyStart) continue
      if (Math.abs(await learnFrom(chess)) > DECIDED) break
      // Also look at a move nobody would play, because imagination sees those too.
      if (!chess.isGameOver() && Math.random() < 0.5) {
        chess.move(randomFrom(chess.moves()))
        await learnFrom(chess)
        chess.undo()
      }
    }
  }
}

// Adds the new lessons to the end of the ones you have. If that goes wrong, yours stay as
// they were, and the new ones stay in their own file.
async function addLessons(fresh, file) {
  if (!existsSync(file)) return renameSync(fresh, file)
  // If the computer once stopped in the middle of adding a lesson, drop that piece.
  const before = Math.floor(statSync(file).size / LESSON_BYTES) * LESSON_BYTES
  truncateSync(file, before)
  try {
    await pipeline(createReadStream(fresh), createWriteStream(file, { flags: 'a' }))
  } catch (error) {
    truncateSync(file, before)
    throw error
  }
  rmSync(fresh)
}

async function main() {
  const wanted = Number(process.argv[2] ?? 2_000_000)
  const championFile = here('../../champion.json')
  const saved = existsSync(championFile) ? JSON.parse(readFileSync(championFile, 'utf8')) : {}
  const weights = { ...ORIGINAL_WEIGHTS, ...saved.weights }
  const gamesFolder = here('../../games')
  const starts = (existsSync(gamesFolder) ? readdirSync(gamesFolder) : [])
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => JSON.parse(readFileSync(`${gamesFolder}/${name}`, 'utf8')).grades?.moves ?? [])
    .map(({ fen }) => fen)

  mkdirSync(here('../../lessons'), { recursive: true })
  const file = here('../../lessons/positions.bin')
  const output = createWriteStream(`${file}.tmp`)
  const began = Date.now()
  let made = 0
  let shown = 0
  let finished = false
  const finish = () => {
    if (finished || !made) return
    finished = true
    output.end(async () => {
      try {
        await addLessons(`${file}.tmp`, file)
      } catch (error) {
        console.error(`Couldn't add the new lessons: ${error.message}`)
        process.exit(1)
      }
      const total = statSync(file).size / LESSON_BYTES
      console.log(`Added ${made.toLocaleString()} lessons. You now have ${total.toLocaleString()} in lessons/positions.bin`)
      process.exit()
    })
  }
  // Stopping throws away unfinished lessons, but mustn't interrupt adding finished ones.
  process.on('SIGTERM', () => finished || process.exit(1))
  process.on('SIGINT', () => (made ? finish() : process.exit(130)))
  console.log(`Making ${wanted.toLocaleString()} lessons. ${starts.length} positions from saved games to start from. ${HELPERS} helpers.`)
  Array.from({ length: HELPERS }, () => {
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { weights, starts },
      resourceLimits: { maxYoungGenerationSizeMb: 8, maxOldGenerationSizeMb: 128 },
    })
    worker.on('error', (error) => {
      if (finished) return
      console.error(error.message)
      process.exit(1)
    })
    worker.on('message', (batch) => {
      if (finished) return
      output.write(batch)
      made += batch.length / LESSON_BYTES
      if (Date.now() - shown > 10_000) {
        shown = Date.now()
        const left = ((wanted - made) * (Date.now() - began)) / made / 60_000
        console.log(`${made.toLocaleString()} done, about ${left.toFixed(0)} min left`)
      }
      if (made >= wanted) finish()
    })
  })
}

if (isMainThread) main()
else work(workerData)
