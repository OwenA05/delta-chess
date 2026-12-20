// Makes src/lib/book.json from Lichess's list of named openings (public domain, CC0):
// https://github.com/lichess-org/chess-openings
// Run it with `npm run book` to pick up new openings.
import { writeFile } from 'node:fs/promises'
import { Chess } from 'chess.js'
import { positionKey } from '../src/lib/position.js'

const SOURCE = 'https://raw.githubusercontent.com/lichess-org/chess-openings/master'

const names = []
const positions = new Map() // position -> its place in `names`, or -1 if it's only on the way to one

for (const volume of 'abcde') {
  const response = await fetch(`${SOURCE}/${volume}.tsv`)
  if (!response.ok) throw new Error(`Couldn't download ${volume}.tsv: error ${response.status}`)
  const [, ...rows] = (await response.text()).trim().split('\n')
  for (const row of rows) {
    const [eco, name, pgn] = row.split('\t')
    const chess = new Chess()
    for (const san of pgn.split(' ').filter((word) => !/^\d+\.$/.test(word))) {
      chess.move(san)
      const key = positionKey(chess.fen())
      if (!positions.has(key)) positions.set(key, -1)
    }
    positions.set(positionKey(chess.fen()), names.push(`${eco} ${name}`) - 1)
  }
}

const lines = [...positions].map(([key, name]) => `${JSON.stringify(key)}:${name}`)
const file = new URL('../src/lib/book.json', import.meta.url)
await writeFile(file, `{"names":${JSON.stringify(names)},\n"positions":{\n${lines.join(',\n')}\n}}\n`)
console.log(`Saved ${names.length} openings and ${positions.size} positions.`)
