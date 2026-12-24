// Makes public/puzzles from Lichess's puzzles (public domain, CC0): https://database.lichess.org
// Run it with `npm run puzzles` to pick up new ones. It downloads about 300 MB. Give it the path
// of a downloaded lichess_db_puzzle.csv.zst to use that instead. It needs `zstd`, because the file
// has skippable frames, which Node can't read.
import { spawn } from 'node:child_process'
import { createReadStream } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { gzipSync } from 'node:zlib'
import { BAND, BANDS } from '../src/lib/endless.js'

const SOURCE = 'https://database.lichess.org/lichess_db_puzzle.csv.zst'
const PER_BAND = 8000
// Only puzzles that many people have played and liked, so the ratings can be trusted.
const good = ({ deviation, popularity, plays }) => deviation <= 90 && popularity >= 85 && plays >= 300

// What a puzzle is about, by Lichess's names. The first that fits is its kind.
const KINDS = {
  mate: /^mate|Mate$/,
  fork: /^fork$/,
  skewer: /^skewer$/,
  trapped: /^trappedPiece$/,
  discovered: /^(discoveredAttack|discoveredCheck|doubleCheck)$/,
  promotion: /^(promotion|underPromotion|advancedPawn)$/,
  pin: /^pin$/,
  hanging: /^hangingPiece$/,
  defender: /^(capturingDefender|deflection|interference)$/,
  attraction: /^(attraction|clearance)$/,
  between: /^(intermezzo|xRayAttack)$/,
  quiet: /^(quietMove|zugzwang)$/,
  defense: /^(defensiveMove|equality)$/,
  attack: /^(exposedKing|kingsideAttack|queensideAttack|attackingF2F7)$/,
  sacrifice: /^sacrifice$/,
  endgame: /^endgame$/,
}
const kindOf = (themes) => Object.keys(KINDS).find((kind) => themes.some((theme) => KINDS[kind].test(theme))) ?? 'other'

async function open(path) {
  if (path) return createReadStream(path)
  const response = await fetch(SOURCE)
  if (!response.ok) throw new Error(`Couldn't download the puzzles: error ${response.status}`)
  return Readable.fromWeb(response.body)
}

const groups = new Map() // band -> kind -> puzzles
const seen = new Set() // games, and opening tricks, that already gave a puzzle
const source = await open(process.argv[2])
const unpack = spawn('zstd', ['-dc'], { stdio: ['pipe', 'pipe', 'inherit'] })
const unpacked = new Promise((resolve, reject) => {
  unpack.on('error', () => reject(new Error("Couldn't run zstd. Is it installed?")))
  unpack.on('close', (code) => (code ? reject(new Error('The puzzles could not be unpacked.')) : resolve()))
})
const sent = Promise.all([pipeline(source, unpack.stdin), unpacked])
sent.catch(() => {}) // reported below, once the reading stops
const rows = createInterface({ input: unpack.stdout })
let total = 0
for await (const row of rows) {
  if (!total++) continue // the names of the columns
  const [id, fen, moves, rating, deviation, popularity, plays, themeText, url, opening] = row.split(',')
  if (!good({ deviation: Number(deviation), popularity: Number(popularity), plays: Number(plays) })) continue
  // Popular openings lead to the same trick again and again, so each is only kept once.
  const themes = themeText.split(' ')
  const trick = themes.includes('opening') ? `${opening?.split(' ')[0]} ${moves.split(' ').slice(1, 4).join(' ')}` : null
  const game = url.split(/[/#]/)[4]
  if (seen.has(game) || (trick && seen.has(trick))) continue
  seen.add(game)
  if (trick) seen.add(trick)

  const band = Math.min(BANDS.last, Math.floor(rating / BAND) * BAND)
  if (band < BANDS.first) continue
  if (!groups.has(band)) groups.set(band, new Map())
  const kinds = groups.get(band)
  const kind = kindOf(themes)
  if (!kinds.has(kind)) kinds.set(kind, [])
  // Sorting by this mixes them up, but the same way every time.
  kinds.get(kind).push({ order: createHash('md5').update(id).digest('hex'), text: [id, rating, kind, fen, moves].join('\t') })
}
await sent // so half a download is never saved

const folder = new URL('../public/puzzles/', import.meta.url)
await mkdir(folder, { recursive: true })
let kept = 0
for (const [band, kinds] of [...groups].sort(([a], [b]) => a - b)) {
  // As even as possible: one of each kind in turn, until there are enough.
  const piles = [...kinds.values()].map((pile) => pile.sort((a, b) => (a.order < b.order ? -1 : 1)))
  const chosen = []
  for (let i = 0; chosen.length < PER_BAND && piles.some((pile) => i < pile.length); i++) {
    for (const pile of piles) if (pile[i] && chosen.length < PER_BAND) chosen.push(pile[i])
  }
  kept += chosen.length
  await writeFile(new URL(`${band}.tsv.gz`, folder), gzipSync(`${chosen.map(({ text }) => text).join('\n')}\n`, { level: 9 }))
  console.log(`${band}: ${chosen.length} (${[...kinds].map(([kind, pile]) => `${kind} ${pile.length}`).join(', ')})`)
}
console.log(`Kept ${kept} of ${total - 1} puzzles.`)
