// Delta's saved files, shared by the website and the training scripts: a JSON file for each
// finished game in ../games, the champion in ../champion.json, and what its variants taught
// us in ../clues.jsonl. The environment variables point tests somewhere else.
import { appendFile, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))

// Write beside the file and swap it in, so a crash can't leave half of it behind. The
// website and a script can be busy at the same time, so each has its own name for it.
async function writeJson(file, data) {
  const draft = `${file}.${process.pid}.tmp`
  await mkdir(dirname(file), { recursive: true })
  await writeFile(draft, JSON.stringify(data, null, 2))
  await rename(draft, file)
}

// The text of a file, or null if there isn't one yet.
const readIfThere = (file) =>
  readFile(file, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return null
    throw error
  })

export function openStorage() {
  const folder = process.env.GAMES_DIR ?? here('../../games')
  const championFile = process.env.CHAMPION_FILE ?? here('../../champion.json')
  const cluesFile = process.env.CLUES_FILE ?? here('../../clues.jsonl')

  const readChampion = async () => JSON.parse(await readIfThere(championFile))

  return {
    // `wanted(id)` can leave some out.
    readGames: async (wanted = () => true) => {
      await mkdir(folder, { recursive: true })
      const files = (await readdir(folder)).filter((name) => name.endsWith('.json') && wanted(name.slice(0, -5)))
      const games = await Promise.all(
        files.map(async (name) => {
          try {
            return JSON.parse(await readFile(join(folder, name), 'utf8'))
          } catch {
            console.warn(`Skipping unreadable game file: ${name}`)
            return null
          }
        }),
      )
      return games.filter(Boolean)
    },
    saveGame: (game) => writeJson(join(folder, `${game.id}.json`), game),

    // null if nobody has been crowned yet
    readChampion,
    // Returns false, and changes nothing, if someone else was crowned in the meantime.
    saveChampion: async ({ version, ...champion }) => {
      const saved = await readChampion()
      if (saved && saved.generation >= champion.generation && saved.crownedAt !== champion.crownedAt) return false
      await writeJson(championFile, champion)
      return true
    },

    // One clue per line, so a new one can simply be added to the end.
    readClues: async () =>
      ((await readIfThere(cluesFile)) ?? '').split('\n').filter(Boolean).flatMap((line) => {
        try {
          return [JSON.parse(line)]
        } catch {
          console.warn('Skipping an unreadable clue')
          return []
        }
      }),
    saveClue: async (clue) => {
      await mkdir(dirname(cluesFile), { recursive: true })
      await appendFile(cluesFile, `${JSON.stringify(clue)}\n`)
    },
  }
}
