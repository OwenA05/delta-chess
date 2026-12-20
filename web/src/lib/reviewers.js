// Who can review a game: Stockfish, or Delta itself. Each `create` makes something with
// `start`, `analyse` and `stop`, like the Engine in engine.js.
import { Engine } from './engine.js'

class DeltaReviewer {
  constructor(weights) {
    this.weights = weights
    this.worker = new Worker(new URL('./review-worker.js', import.meta.url), { type: 'module' })
  }

  ask(message) {
    return new Promise((resolve, reject) => {
      this.worker.onerror = () => reject(new Error('Delta hit a problem while reviewing.'))
      this.worker.onmessage = ({ data }) => resolve(data)
      this.worker.postMessage(message)
    })
  }

  start() {
    return this.ask({ weights: this.weights })
  }

  analyse(fen) {
    return this.ask({ fen })
  }

  stop() {
    this.worker.terminate()
  }
}

export const REVIEWERS = {
  stockfish: { label: 'Stockfish', create: () => new Engine() },
  delta: { label: 'Delta', create: (weights) => new DeltaReviewer(weights) },
}

// The last choice, remembered by the browser.
export const savedReviewer = () => (localStorage.getItem('reviewer') === 'delta' ? 'delta' : 'stockfish')
export const saveReviewer = (reviewer) => localStorage.setItem('reviewer', reviewer)
