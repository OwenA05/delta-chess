// Do newly trained eyes play better than the ones Delta has now?
//   npm run exam                  400 games. If the new eyes clearly win, they're put in
//   npm run exam -- 100           the same with 100 games
//   npm run exam -- 400 openings  the same, but starting from popular openings where one side is a bit ahead
//   npm run exam -- 400 simple    Delta's eyes now against the simple rules alone. Changes nothing
import { copyFileSync, existsSync, readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { Chess } from 'chess.js'
import { makeOpening } from '../src/lib/arena.js'
import { loadBrain } from '../src/lib/brain.js'
import { OPENINGS } from '../src/lib/openings.js'
import { emptyScore, gamesIn, pointsIn, provenBetter } from '../src/lib/proof.js'
import { ORIGINAL_WEIGHTS } from '../src/lib/weights.js'
import { report } from './report.js'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))
const NEW_EYES = process.env.NEW_EYES ?? here('../../lessons/new-eyes.json')
const DELTA_EYES = here('../src/lib/learned-eyes.json')
// Equal time, not equal positions, so eyes that are slower have to make up for it.
const THINK_MS = Number(process.env.THINK_MS ?? 100)

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))

function championWeights() {
  const file = (process.env.CHAMPION_FILE ?? here('../../champion.json'))
  return { ...ORIGINAL_WEIGHTS, ...(existsSync(file) ? readJson(file).weights : {}) }
}

// Plays each opening twice with the colors swapped. Plays the one it's given, or makes one up.
async function play({ simple }) {
  const createBrain = await loadBrain()
  const weights = championWeights()
  const player = (network) => createBrain({ weights, network, shelves: 2 ** 16 })
  const current = player(readJson(DELTA_EYES))
  const challenger = simple ? current : player(readJson(NEW_EYES))
  const defender = simple ? player(null) : current
  parentPort.on('message', (given) => {
    const opening = given ?? makeOpening()
    const results = ['w', 'b'].map((color) => {
      const chess = new Chess()
      challenger.forget()
      defender.forget()
      opening.forEach((move) => chess.move(move))
      while (!chess.isGameOver()) {
        const brain = chess.turn() === color ? challenger : defender
        const { from, to, promotion } = brain.think(chess, { thinkMs: THINK_MS })
        chess.move({ from, to, promotion })
      }
      if (!chess.isCheckmate()) return 'draws'
      return chess.turn() === color ? 'losses' : 'wins'
    })
    parentPort.postMessage(results)
  })
}

function main() {
  const games = Number(process.argv[2] ?? 400)
  const simple = process.argv[3] === 'simple'
  const openings = process.argv[3] === 'openings'
  const score = emptyScore()
  const percent = () => `${((100 * pointsIn(score)) / gamesIn(score)).toFixed(1)}%`
  console.log(simple ? "Delta's learned eyes against the simple rules alone" : 'New eyes against the eyes Delta has now')
  if (openings) console.log('Games start from popular openings')

  // Play exactly the openings that were asked for. Ending as soon as there are enough games
  // would leave out some of the longest ones.
  let dealt = 0
  const deal = (worker) => {
    if (!openings) worker.postMessage(null)
    else if (dealt < games / 2) worker.postMessage(OPENINGS[dealt++ % OPENINGS.length].moves)
  }

  for (let i = 0; i < Math.max(1, availableParallelism() - 4); i++) {
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { simple },
      resourceLimits: { maxOldGenerationSizeMb: 256 },
    })
    worker.on('error', (error) => {
      console.error(error.message)
      process.exit(1)
    })
    worker.on('message', (results) => {
      results.forEach((result) => score[result]++)
      report({ score, part: Math.min(1, gamesIn(score) / games) })
      if (gamesIn(score) % 40 === 0) console.log(`${gamesIn(score)} games: ${percent()}`)
      if (gamesIn(score) < games) return deal(worker)
      console.log(`${score.wins} won, ${score.draws} drawn, ${score.losses} lost: ${percent()}`)
      if (!simple) {
        const passed = provenBetter(score)
        report({ passed })
        if (passed) {
          copyFileSync(NEW_EYES, DELTA_EYES)
          console.log('The new eyes are clearly better, so Delta now uses them.')
        } else console.log("That isn't a clear win, so Delta keeps the eyes it has.")
      }
      process.exit()
    })
    deal(worker)
  }
}

if (isMainThread) main()
else play(workerData)
