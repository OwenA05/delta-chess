// Plays the champion Delta against another player, to check it's really better.
//   npm run match                     40 games against the original weights
//   npm run match -- rust-1 100       100 games against the Delta before its search was sharpened
// opponents/index.js lists everyone it can play. The Matches tab on the website does the same.
import { existsSync, readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { ORIGINAL_WEIGHTS } from '../src/lib/weights.js'
import { createChampion, OPPONENTS } from './opponents/index.js'

const thinkMs = 100 // less than in real games, so the match doesn't take all day

const championFile = process.env.CHAMPION_FILE ?? new URL('../../champion.json', import.meta.url)
const champion = existsSync(championFile) ? JSON.parse(readFileSync(championFile, 'utf8')) : { generation: 0 }
const weights = { ...ORIGINAL_WEIGHTS, ...champion.weights }

const [name = 'original', games = 40] = process.argv.slice(2)
if (!OPPONENTS[name]) {
  console.error(`No opponent called "${name}". Choose from: ${Object.keys(OPPONENTS).join(', ')}`)
  process.exit(1)
}

const delta = await createChampion(weights)
const opponent = await OPPONENTS[name].create(weights)
const score = { wins: 0, draws: 0, losses: 0 }
for (let i = 0; i < Number(games); i++) {
  const deltaColor = i % 2 ? 'b' : 'w'
  const chess = new Chess()
  while (!chess.isGameOver()) {
    const { from, to, promotion } = (chess.turn() === deltaColor ? delta : opponent)(chess, thinkMs)
    chess.move({ from, to, promotion })
  }
  if (!chess.isCheckmate()) score.draws++
  else if (chess.turn() === deltaColor) score.losses++
  else score.wins++
}
console.log(`Delta (generation ${champion.generation}) against ${name}, ${games} games:`)
console.log(`${score.wins} wins, ${score.draws} draws, ${score.losses} losses`)
