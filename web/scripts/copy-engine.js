// Copies the browser build of Stockfish somewhere the website can load it from.
import { copyFileSync, mkdirSync } from 'node:fs'

const from = new URL('../node_modules/stockfish/bin/', import.meta.url)
const to = new URL('../public/stockfish/', import.meta.url)

mkdirSync(to, { recursive: true })
for (const file of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) {
  copyFileSync(new URL(file, from), new URL(file, to))
}
