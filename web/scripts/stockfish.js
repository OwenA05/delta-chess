// Talks to Stockfish, which plays and grades Delta's training games. Only the scripts use it:
// on the website, Delta does the grading. Import web-workers.js first.
import { FULL_STRENGTH } from '../src/lib/levels.js'

const PROGRAM = 'stockfish-19-lite-single.js' // from the stockfish package
const DEPTH = 16
// Nearly every position takes less than a second, but when one side is far ahead, Stockfish
// can get lost for minutes.
const LONGEST_MS = 10_000
// Saved with every grade.
export const STOCKFISH = { engine: 'Stockfish 19 lite', depth: DEPTH }

export class Engine {
  constructor() {
    this.worker = new Worker(PROGRAM)
  }

  // Send a command and collect replies until a line starts with `until`.
  ask(command, until) {
    return new Promise((resolve, reject) => {
      const lines = []
      this.worker.onerror = () => reject(new Error('Stockfish could not start.'))
      this.worker.onmessage = ({ data }) => {
        lines.push(String(data))
        if (String(data).startsWith(until)) resolve(lines)
      }
      this.worker.postMessage(command)
    })
  }

  // Give a `level` from levels.js to play games at that strength. Leave it out for grading.
  async start({ level } = {}) {
    await this.ask('uci', 'uciok')
    if (!level) {
      this.worker.postMessage('setoption name MultiPV value 2')
    } else if (level !== FULL_STRENGTH) {
      this.worker.postMessage('setoption name UCI_LimitStrength value true')
      this.worker.postMessage(`setoption name UCI_Elo value ${level}`)
    }
  }

  async newGame() {
    this.worker.postMessage('ucinewgame')
    await this.ask('isready', 'readyok')
  }

  // `moves` is the game so far, like ["e2e4", "e7e5"].
  async chooseMove(moves, thinkMs) {
    this.worker.postMessage(`position startpos${moves.length ? ` moves ${moves.join(' ')}` : ''}`)
    const output = await this.ask(`go movetime ${thinkMs}`, 'bestmove')
    const move = output.at(-1).split(' ')[1]
    return { from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] }
  }

  // Returns up to two candidate lines, best first, scored from White's side.
  async analyse(fen) {
    await this.newGame()
    this.worker.postMessage(`position fen ${fen}`)
    const output = await this.ask(`go depth ${DEPTH} movetime ${LONGEST_MS}`, 'bestmove')

    const sign = fen.split(' ')[1] === 'w' ? 1 : -1
    const lines = []
    for (const text of output) {
      const match = text.match(/ multipv (\d+) .*?score (cp|mate) (-?\d+)(.*?) pv (.+)/)
      if (!match || match[4].includes('bound')) continue
      const [, rank, kind, value, , pv] = match
      lines[rank - 1] = { [kind]: sign * Number(value), pv: pv.trim().split(' ') }
    }
    return lines
  }

  stop() {
    this.worker.terminate()
  }
}
