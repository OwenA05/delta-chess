// Finds better weights for Delta by letting slightly different Deltas fight it out.
import { DELTA_VERSION } from './version.js'
import { mergeClues, ROUNDS_TO_MERGE, roundsIn } from './merge.js'
import { addResult, emptyScore, gamesIn, pointsIn, provenBetter } from './proof.js'
import { makeVariant } from './weights.js'

export const PLAYERS = 10 // the champion and nine variants
const ROUNDS = 2 // openings per pair in the tournament. Each one is two games
export const TITLE_GAMES = 200

const WORKERS = Math.max(1, Math.min(16, (navigator.hardwareConcurrency || 2) - 4))

// Runs `generations` rounds of tournament plus title match. Then, if there are enough
// clues, the finale: all of them are merged into one Delta, which plays for the title.
//   onUpdate(state)                     after every few games
//   onCrown(champion, weights, score)   must return the new champion
//   onClue(clue)                        a finished contest, worth remembering
//   getClues()                          must return all clues, old and new
//   onDone(error)                       at the end
// Returns a function that stops everything.
export function evolve({ champion, generations, onUpdate, onCrown, onClue, getClues, onDone }) {
  let stopped = false
  const workers = Array.from(
    { length: WORKERS },
    () => new Worker(new URL('./arena-worker.js', import.meta.url), { type: 'module' }),
  )
  const stop = () => {
    stopped = true
    workers.forEach((worker) => worker.terminate())
  }

  // Shares the matches out between the workers. `onResult` hears about each one.
  const playAll = (matches, onResult) => {
    let next = 0
    return Promise.all(
      workers.map(
        (worker) =>
          new Promise((resolve, reject) => {
            let match
            const deal = () => {
              match = matches[next++]
              if (match) worker.postMessage({ first: match.first.weights, second: match.second.weights })
              else resolve()
            }
            worker.onmessage = ({ data }) => {
              if (stopped) return
              onResult(match, data)
              deal()
            }
            worker.onerror = () => reject(new Error('A Delta hit a problem during its game.'))
            deal()
          }),
      ),
    )
  }

  const remember = (kind, contestants) =>
    onClue({
      deltaVersion: DELTA_VERSION,
      kind,
      players: contestants.map(({ weights, score }) => ({ weights, score: { ...score } })),
    })

  // Returns whoever is champion afterwards.
  const playForTitle = async (kind, weights, reigning, report) => {
    const title = emptyScore()
    report({ title: { ...title } })
    const match = { first: { weights }, second: reigning }
    await playAll(Array(TITLE_GAMES / 2).fill(match), (_, results) => {
      results.forEach((result) => addResult(title, result))
      report({ title: { ...title } })
    })
    const { wins, draws, losses } = title
    remember(kind, [
      { weights, score: title },
      { weights: reigning.weights, score: { wins: losses, draws, losses: wins } },
    ])
    // The best of ten is often just the luckiest, so it must win by more than luck.
    const crowned = provenBetter(title)
    report({ title: { ...title }, crowned })
    return crowned ? onCrown(reigning, weights, title) : reigning
  }

  const runGeneration = async (number, reigning) => {
    const players = [
      { name: 'Champion', weights: reigning.weights, score: emptyScore() },
      ...Array.from({ length: PLAYERS - 1 }, (_, i) => ({
        name: `Variant ${i + 1}`,
        weights: makeVariant(reigning.weights),
        score: emptyScore(),
      })),
    ]
    const matches = []
    for (let round = 0; round < ROUNDS; round++) {
      players.forEach((first, i) => players.slice(i + 1).forEach((second) => matches.push({ first, second })))
    }
    const report = (extra) =>
      onUpdate({
        number,
        total: matches.length * 2,
        played: players.reduce((sum, { score }) => sum + gamesIn(score), 0) / 2,
        players: players.map(({ name, score }) => ({ name, score: { ...score } })),
        ...extra,
      })

    report({ stage: 'tournament' })
    await playAll(matches, ({ first, second }, results) => {
      for (const result of results) {
        addResult(first.score, result)
        addResult(second.score, 1 - result)
      }
      report({ stage: 'tournament' })
    })

    remember('tournament', players)

    const challenger = players.slice(1).sort((a, b) => pointsIn(b.score) - pointsIn(a.score))[0]
    return playForTitle('title', challenger.weights, reigning, (extra) =>
      report({ stage: 'title', challenger: challenger.name, ...extra }),
    )
  }

  const runFinale = async (reigning) => {
    const weights = mergeClues(getClues(), reigning.weights)
    const report = (extra) => onUpdate({ stage: 'merge', challenger: 'Merged Delta', merged: weights, ...extra })
    const changed = Object.keys(weights).some((name) => weights[name] !== reigning.weights[name])
    if (changed) await playForTitle('merge', weights, reigning, report)
    else report({ unchanged: true })
  }

  const run = async () => {
    let reigning = champion
    for (let number = 1; number <= generations && !stopped; number++) {
      reigning = await runGeneration(number, reigning)
    }
    if (!stopped && roundsIn(getClues()) >= ROUNDS_TO_MERGE) await runFinale(reigning)
  }
  run().then(
    () => {
      stop()
      onDone(null)
    },
    (error) => {
      stop()
      onDone(error)
    },
  )
  return stop
}
