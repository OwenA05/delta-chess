// The endless puzzles: your rating, and which puzzle comes next.
import { Chess } from 'chess.js'
import { readableLine } from './game.js'
import { publicFile } from './site.js'

export const START = 1000
const LOWEST = 100
// What a win or a loss is worth, by how many you've had in a row. The last one is the most.
export const WIN = [10, 12, 14, 17, 20, 24, 29, 35, 42, 50]
export const LOSS = [10, 13, 16, 20, 25]
const HALF = 5 // for solving it with half the hints or fewer

// Puzzles are kept in one file for every hundred points of rating.
export const BAND = 100
export const BANDS = { first: 400, last: 2900 }
export const bandOf = (rating) => Math.min(BANDS.last, Math.max(BANDS.first, Math.floor(rating / BAND) * BAND))

const REST = 5 // how many puzzles pass before the same kind can come back
const NEAR = 50 // how far a puzzle can be from your rating, if there are enough of them

export const newClimb = () => ({ rating: START, wins: 0, losses: 0, best: 0, results: [], kinds: [], current: null })

const worth = (table, count) => table[Math.min(count, table.length) - 1]

// Your climb after a puzzle. `result` is 'solved', 'hinted' or 'missed'.
export function score(climb, result, kind) {
  const wins = result === 'solved' ? climb.wins + 1 : 0
  const losses = result === 'missed' ? climb.losses + 1 : 0
  const change = wins ? worth(WIN, wins) : losses ? -worth(LOSS, losses) : HALF
  return {
    rating: Math.max(LOWEST, climb.rating + change),
    wins,
    losses,
    best: Math.max(climb.best, wins),
    results: [...(climb.results.length >= 10 ? [] : climb.results), result],
    kinds: [...climb.kinds, kind].slice(-REST),
    current: null,
  }
}

// Some web hosts unpack .gz files on the way, so look at how it starts.
async function unpack(response) {
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes)
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
}

const files = new Map() // band -> its puzzles
function loadBand(band) {
  if (!files.has(band)) {
    const loading = fetch(publicFile(`puzzles/${band}.tsv.gz`)).then(async (response) => {
      if (!response.ok) throw new Error(`The site answered with error ${response.status}.`)
      return readBand(await unpack(response))
    })
    loading.catch(() => files.delete(band)) // so it can be tried again
    files.set(band, loading)
  }
  return files.get(band)
}

export const readBand = (text) =>
  text.trim().split('\n').map((row) => {
    const [id, rating, kind, fen, moves] = row.split('\t')
    return { id, rating: Number(rating), kind, fen, moves }
  })

const any = (list) => list[Math.floor(Math.random() * list.length)]

// A puzzle you haven't seen, close to your rating, that isn't like your last few. It looks
// further from your rating only when it has to. Returns null if there's nothing left.
export async function pickPuzzle({ rating, kinds }, seen, load = loadBand) {
  const target = Math.min(BANDS.last + BAND - 1, Math.max(BANDS.first, rating))
  for (let reach = NEAR; reach <= BANDS.last; reach *= 2) {
    const bands = []
    for (let band = bandOf(target - reach); band <= bandOf(target + reach); band += BAND) bands.push(band)
    const fresh = (await Promise.all(bands.map(load))).flat().filter(
      (puzzle) => Math.abs(puzzle.rating - target) <= reach && !seen.has(puzzle.id) && !kinds.includes(puzzle.kind),
    )
    // The kind is picked first, so the common ones don't crowd out the rest.
    if (fresh.length) {
      const kind = any([...new Set(fresh.map((puzzle) => puzzle.kind))])
      return any(fresh.filter((puzzle) => puzzle.kind === kind))
    }
  }
  return null
}

// Sets a puzzle up for the board. The first move is the other side's, and the rest is the answer.
export function openPuzzle({ id, kind, fen, moves }) {
  const [first, ...pv] = moves.split(' ')
  const history = readableLine(fen, [first], 1)
  const start = history[0].after
  const last = readableLine(start, pv, pv.length).at(-1)
  const mate = new Chess(last.after).isCheckmate()
  const mine = Math.ceil(pv.length / 2)
  return { id, kind, fen: start, history, puzzle: mate ? { pv, mate: last.color === 'w' ? mine : -mine } : { pv }, finalFen: last.after }
}
