// Plays the champion Delta against an older one, many games at once.
import { addResult, emptyScore } from './proof.js'

const WORKERS = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 2) - 4))

// `opponent` is a name from scripts/opponents/index.js, and `games` an even number.
// Calls onScore(score) after each game and onDone(error) at the end.
// Returns a function that stops the match.
export function playMatch({ weights, opponent, games, thinkMs, onScore, onDone }) {
  const score = emptyScore()
  let openings = games / 2 // each one is played twice
  let left = games
  const workers = Array.from(
    { length: Math.min(WORKERS, openings) },
    () => new Worker(new URL('./match-worker.js', import.meta.url), { type: 'module' }),
  )
  const stop = () => workers.forEach((worker) => worker.terminate())

  workers.forEach((worker) => {
    const deal = () => {
      if (openings-- > 0) worker.postMessage({ weights, opponent, thinkMs })
    }
    worker.onmessage = ({ data: { result, last } }) => {
      addResult(score, result)
      onScore({ ...score })
      if (--left === 0) {
        stop()
        onDone(null)
      } else if (last) deal()
    }
    worker.onerror = () => {
      stop()
      onDone(new Error('A Delta hit a problem during its game.'))
    }
    deal()
  })
  return stop
}
