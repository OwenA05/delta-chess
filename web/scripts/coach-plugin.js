// Lets the Coach tab save your games, their grades, and how your puzzles are going. Everything
// goes in one folder on this computer: a file for each game, and puzzles.json.
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { handle } from './api.js'

const ID = /^[\w-]{1,80}$/ // becomes a file name, so only harmless characters

export default function coachPlugin(folder) {
  const gamesFolder = join(folder, 'games')
  const puzzlesFile = join(folder, 'puzzles.json')

  const write = async (file, data) => {
    await mkdir(gamesFolder, { recursive: true })
    // Keeps git away from this folder, even if the main .gitignore changes one day.
    await writeFile(join(folder, '.gitignore'), '*\n')
    // Written beside the file and swapped in, so a crash can't leave half of it behind.
    await writeFile(`${file}.tmp`, JSON.stringify(data))
    await rename(`${file}.tmp`, file)
  }

  const read = async (file, fallback) => {
    try {
      return JSON.parse(await readFile(file, 'utf8'))
    } catch (error) {
      if (error.code === 'ENOENT') return fallback
      throw error
    }
  }

  const list = async () => {
    await mkdir(gamesFolder, { recursive: true })
    const files = (await readdir(gamesFolder)).filter((name) => name.endsWith('.json'))
    const games = await Promise.all(
      files.map((name) =>
        read(join(gamesFolder, name)).catch(() => console.warn(`Skipping unreadable game file: ${name}`)),
      ),
    )
    return { games: games.filter(Boolean), puzzles: await read(puzzlesFile, {}) }
  }

  const save = async ({ game, puzzle, startOver }) => {
    if (startOver === true) {
      await rm(gamesFolder, { recursive: true, force: true })
      await rm(puzzlesFile, { force: true })
      return 200
    }
    if (game) {
      if (!ID.test(game.id) || typeof game.pgn !== 'string') return 400
      await write(join(gamesFolder, `${game.id}.json`), game)
      return 200
    }
    if (typeof puzzle?.id !== 'string' || typeof puzzle.progress !== 'object') return 400
    const puzzles = await read(puzzlesFile, {})
    await write(puzzlesFile, { ...puzzles, [puzzle.id]: puzzle.progress })
    return 200
  }

  // One at a time, so two answers in a row can't overwrite each other.
  let last = Promise.resolve()
  const saveInTurn = (data) => (last = last.catch(() => {}).then(() => save(data ?? {})))

  const attach = (server) => void server.middlewares.use('/api/coach', handle(list, saveInTurn))
  return { name: 'coach', configureServer: attach, configurePreviewServer: attach }
}
