// Plays Delta against Stockfish, grades every game, and adds them to Delta's notebook.
//   npm run train                     20 games against Stockfish 1700
//   npm run train -- 100 2400         100 games against Stockfish 2400
//   npm run train -- 100 full         100 games against Stockfish at full strength
//   npm run train -- 400 2800 openings    the same, but starting from popular openings
// Press Ctrl+C to stop. Finished games are kept, and graded next time if they weren't yet.
import './web-workers.js'
import { analyseGame } from '../src/lib/analysis.js'
import { complete } from '../src/lib/crown.js'
import { readGame } from '../src/lib/game.js'
import { buildGrades } from '../src/lib/grades.js'
import { levelName, LEVELS } from '../src/lib/levels.js'
import { addToNotebook, buildNotebook, goodMovesFor } from '../src/lib/notebook.js'
import { addResult, emptyScore, gamesIn, percent } from '../src/lib/proof.js'
import { deltaOutcome } from '../src/lib/record.js'
import { CURRENT_NAME } from './opponents/index.js'
import { simulate } from './simulation.js'
import { Engine, STOCKFISH } from './stockfish.js'
import { openStorage } from './storage.js'
import { count, fail, say, startLongJob, status } from './terminal.js'

const MOST_GAMES = 10_000
const POINTS = { win: 1, draw: 0.5, loss: 0 }

const words = process.argv.slice(2)
const openingStarts = words.at(-1) === 'openings' && Boolean(words.pop())
const [gamesWord = '20', levelWord = '1700', ...extra] = words
const games = count(gamesWord, 'Games', MOST_GAMES)
const stockfishElo = LEVELS.find((level) => String(level) === levelWord)
if (!stockfishElo) fail(`Stockfish can't play at "${levelWord}". Choose from: ${LEVELS.join(', ')}`)
if (extra.length) fail(`I don't know what "${extra.join(' ')}" means. Try: npm run train -- 100 2400 openings`)

const storage = openStorage()
const champion = complete(await storage.readChampion())
const saved = await storage.readGames()
const notebook = buildNotebook(saved)
const knownBefore = notebook.size

const waiting = saved.filter((record) => record.stockfishElo && !record.grades) // games to grade
const score = emptyScore()
let playing = true
let grading = false
let unfinished = Promise.resolve() // saves of ungraded games

const scoreText = () => `${score.wins} won, ${score.draws} drawn, ${score.losses} lost`
const toGrade = () => waiting.length + (grading ? 1 : 0)
const update = () =>
  status(`${gamesIn(score)}/${games} games · ${scoreText()}${toGrade() ? ` · ${toGrade()} to grade` : ''}`)
const finish = () => {
  say(`${CURRENT_NAME}: ${scoreText()}${gamesIn(score) ? ` (${percent(score)})` : ''}`)
  say(`Notebook: ${knownBefore.toLocaleString()} → ${notebook.size.toLocaleString()} positions`)
}

const grade = (record) =>
  new Promise((resolve, reject) => {
    const game = readGame(record.pgn)
    analyseGame(
      game,
      (analysis) => analysis.every(Boolean) && resolve({ ...record, grades: buildGrades(record, game, analysis, STOCKFISH) }),
      reject,
      () => new Engine(),
    )
  })

// Grades one game at a time, while the others are still being played.
async function gradeAll() {
  if (grading) return
  grading = true
  while (waiting.length) {
    const graded = await grade(waiting.shift())
    await unfinished // so the graded one is written last
    await storage.saveGame(graded)
    addToNotebook(notebook, graded.grades)
    update()
  }
  grading = false
  if (playing) return
  finish()
  process.exit()
}
const stopEarly = (error) => fail(`Training stopped early. ${error.message}`)

say(`${CURRENT_NAME} against Stockfish ${levelName(stockfishElo)}${openingStarts ? ', from popular openings' : ''}`)
if (waiting.length) say(`${waiting.length} from last time to grade`)
startLongJob(() => {
  finish()
  if (toGrade()) say(`${toGrade()} still to grade. They're saved, and will be graded next time.`)
})
update()

simulate({
  games,
  stockfishElo,
  openingStarts,
  champion,
  lookUp: (fen) => goodMovesFor(notebook, fen),
  onGame: (record) => {
    addResult(score, POINTS[deltaOutcome(record)])
    // Saved before it's graded, so stopping can't lose it.
    unfinished = Promise.all([unfinished, storage.saveGame(record)])
    waiting.push(record)
    update()
    gradeAll().catch(stopEarly)
  },
  onDone: (error) => {
    if (error) stopEarly(error)
    playing = false
    gradeAll().catch(stopEarly)
  },
})
gradeAll().catch(stopEarly)
