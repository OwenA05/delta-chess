// Fails if the website's main JavaScript file grows past its budget. Run it after
// `npm run build`. Big things, like Delta's network and the opening book, belong in
// files that load only when they're needed.
import { readdirSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const BUDGET_KB = 200 // gzipped
const assets = new URL('../dist/assets/', import.meta.url)
const main = readdirSync(assets).filter((name) => /^index-.*\.js$/.test(name))
if (main.length !== 1) throw new Error(`Expected one main file in dist/assets, found ${main.length}. Run npm run build first.`)

const kb = gzipSync(readFileSync(new URL(main[0], assets))).length / 1024
console.log(`${main[0]}: ${kb.toFixed(1)} KB gzipped (budget ${BUDGET_KB} KB)`)
if (kb > BUDGET_KB) {
  console.error('Too big. Find what the main file imports that only a worker or one tab needs, and load it with import().')
  process.exit(1)
}
