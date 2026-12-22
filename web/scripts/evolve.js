// Lets slightly different Deltas fight it out. The best one becomes champion, but only if it
// clearly beats the champion in a 200-game title match.
//   npm run evolve            5 rounds
//   npm run evolve -- 20      20 rounds
// Press Ctrl+C to stop. Finished rounds are kept.
import './web-workers.js'
import { complete, crownNext } from '../src/lib/crown.js'
import { evolve, TITLE_GAMES } from '../src/lib/evolution.js'
import { ROUNDS_TO_MERGE, roundsIn } from '../src/lib/merge.js'
import { gamesIn, percent } from '../src/lib/proof.js'
import { ORIGINAL_WEIGHTS, WEIGHT_INFO } from '../src/lib/weights.js'
import { openStorage } from './storage.js'
import { count, fail, say, startLongJob, status } from './terminal.js'

const MOST_ROUNDS = 1000

const [roundsWord = '5', ...extra] = process.argv.slice(2)
const rounds = count(roundsWord, 'Rounds', MOST_ROUNDS)
if (extra.length) fail(`I don't know what "${extra.join(' ')}" means. Try: npm run evolve -- 20`)

const storage = openStorage()
const first = complete(await storage.readChampion())
const clues = await storage.readClues()
let champion = first
let saving = Promise.resolve() // saves happen one after another

const save = (work) => {
  saving = saving.then(work)
  saving.catch((error) => fail(`Evolving stopped early, because something couldn't be saved. ${error.message}`))
}

function showUpdate({ stage, number, played, total, title, challenger, crowned, unchanged }) {
  const name = number ? `Round ${number}/${rounds}` : 'Finale'
  if (unchanged) say(`${name}: the clues don't suggest any changes`)
  else if (crowned !== undefined) {
    const { wins, draws, losses } = title
    say(`${name}: ${challenger} scored ${percent(title)} (${wins} won, ${draws} drawn, ${losses} lost). ${crowned ? 'New champion!' : 'The champion stays.'}`)
  } else if (stage === 'tournament') status(`${name} · tournament ${played}/${total} games`)
  else status(`${name} · ${challenger} against the champion ${gamesIn(title)}/${TITLE_GAMES} games${gamesIn(title) ? ` · ${percent(title)}` : ''}`)
}

function finish() {
  if (champion === first) return say(`The champion is still generation ${champion.generation}.`)
  say(`The champion is now generation ${champion.generation}:`)
  for (const [name, { label }] of Object.entries(WEIGHT_INFO)) {
    const [before, now] = [first.weights[name], champion.weights[name]]
    if (before !== now) say(`  ${label}: ${before} → ${now} (originally ${ORIGINAL_WEIGHTS[name]})`)
  }
}

say(`Champion: ${champion.generation ? `generation ${champion.generation}` : 'the original'} · ${Math.min(roundsIn(clues), ROUNDS_TO_MERGE)}/${ROUNDS_TO_MERGE} rounds of clues for a finale`)
startLongJob(finish)

evolve({
  champion,
  generations: rounds,
  onUpdate: showUpdate,
  onCrown: (old, weights, titleMatch) => {
    const next = crownNext(old, weights, titleMatch)
    champion = next
    save(async () => {
      if (!(await storage.saveChampion(next))) throw new Error('Someone else was crowned in the meantime, maybe on the website.')
    })
    return next
  },
  onClue: (clue) => {
    clues.push(clue)
    save(() => storage.saveClue(clue))
  },
  getClues: () => clues,
  onDone: async (error) => {
    if (error) fail(`Evolving stopped early. ${error.message}`)
    await saving
    finish()
    process.exit()
  },
})
