// Delta as the judge: it grades your games, checks puzzles and shows the best move.
import { useEffect, useRef, useState } from 'react'
import { finishedLines } from './game.js'

export class Grader {
  constructor() {
    this.worker = new Worker(new URL('./grader-worker.js', import.meta.url), { type: 'module' })
  }

  ask(message) {
    return new Promise((resolve, reject) => {
      this.worker.onerror = () => reject(new Error('Delta hit a problem while grading.'))
      this.worker.onmessage = ({ data }) => resolve(data)
      this.worker.postMessage(message)
    })
  }

  start() {
    return this.ask({})
  }

  // Returns up to two candidate lines, best first, scored from White's side. See
  // grade-position.js for what `how` can say.
  analyse(fen, how) {
    return this.ask({ fen, how })
  }

  stop() {
    this.worker.terminate()
  }
}

// Grades positions one at a time while you try out moves, so it has to answer quickly.
class LiveGrader {
  constructor(onResult, onError) {
    Object.assign(this, { grader: new Grader(), onResult, onError })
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
      await (this.started ??= this.grader.start())
      while (this.queue.length) {
        const fen = this.queue.shift()
        const lines = finishedLines(fen) ?? (await this.grader.analyse(fen))
        this.done.add(fen)
        this.onResult(fen, lines)
      }
    } catch (error) {
      this.onError(error)
    }
    this.busy = false
  }
}

// Grades the positions it's given, most urgent first. Returns { fen: lines }.
export function useLiveGrades(fens, onError) {
  const [found, setFound] = useState({})
  const live = useRef(null)
  useEffect(
    () => () => {
      live.current?.grader.stop()
      live.current = null
    },
    [],
  )
  useEffect(() => {
    if (!fens.length) return
    live.current ??= new LiveGrader((fen, lines) => setFound((all) => ({ ...all, [fen]: lines })), onError)
    live.current.want(fens)
  }, [fens.join()])
  return found
}
