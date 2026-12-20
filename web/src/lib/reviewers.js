// Who can review a game: Stockfish, or Delta itself. Each `create` makes something with
// `start`, `analyse` and `stop`, like the Engine in engine.js.
import { useEffect, useRef, useState } from 'react'
import { Engine } from './engine.js'
import { finishedLines } from './game.js'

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

// Grades positions one at a time while you try out moves, so it has to answer quickly.
class LiveReviewer {
  constructor(engine, onResult, onError) {
    Object.assign(this, { engine, onResult, onError })
    this.done = new Set()
    this.queue = []
  }

  // Replaces what's waiting, most urgent first. Anything already graded is skipped.
  want(fens) {
    this.queue = fens.filter((fen) => !this.done.has(fen))
    if (!this.busy) this.run()
  }

  async run() {
    this.busy = true
    try {
      await (this.started ??= this.engine.start())
      while (this.queue.length) {
        const fen = this.queue.shift()
        const lines = finishedLines(fen) ?? (await this.engine.analyse(fen))
        this.done.add(fen)
        this.onResult(fen, lines)
      }
    } catch (error) {
      this.onError(error)
    }
    this.busy = false
  }
}

// Has every reviewer grade the positions it's given. `wanted` is { stockfish: [fen, ...], ... },
// most urgent first. Returns the same, but with { fen: lines } for each.
export function useLiveReviews(wanted, weights, onError) {
  const [found, setFound] = useState({})
  const live = useRef({})
  useEffect(
    () => () => {
      Object.values(live.current).forEach(({ engine }) => engine.stop())
      live.current = {}
    },
    [],
  )
  useEffect(() => {
    for (const [name, fens] of Object.entries(wanted)) {
      if (!fens.length || (name === 'delta' && !weights)) continue
      live.current[name] ??= new LiveReviewer(
        REVIEWERS[name].create(weights),
        (fen, lines) => setFound((all) => ({ ...all, [name]: { ...all[name], [fen]: lines } })),
        onError,
      )
      live.current[name].want(fens)
    }
  }, [JSON.stringify(wanted), weights])
  return found
}
