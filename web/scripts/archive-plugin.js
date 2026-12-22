// Lets the website save things as files: one JSON file per finished game, one for the
// champion Delta, and one for the clues its variants leave behind.
import { appendFile, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { addToNotebook, buildNotebook, goodMovesFor } from '../src/lib/notebook.js'
import { summarize } from '../src/lib/summary.js'
import { handle } from './api.js'

// Write beside the file and swap it in, so a crash can't leave half of it behind.
async function writeJson(file, data) {
  await mkdir(dirname(file), { recursive: true })
  await writeFile(`${file}.tmp`, JSON.stringify(data, null, 2))
  await rename(`${file}.tmp`, file)
}

export default function archivePlugin(folder, championFile, cluesFile) {
  const list = async () => {
    await mkdir(folder, { recursive: true })
    const files = (await readdir(folder)).filter((name) => name.endsWith('.json'))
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
  }

  const saveGame = async (game) => {
    // The id becomes a file name, so only allow harmless characters.
    if (!/^[\w-]{1,80}$/.test(game?.id) || typeof game.pgn !== 'string') return 400
    await writeJson(join(folder, `${game.id}.json`), game)
    // The game is saved either way. If the notebook couldn't be built, it's rebuilt later.
    if (notebook) await notebook.then((book) => addToNotebook(book, game.grades), () => {})
    return 200
  }

  // Delta's notebook, built from every graded game when the server starts, then kept
  // up to date as graded games are saved. The page asks about one position at a time,
  // because the whole notebook is too big to send.
  let notebook = null
  const loadNotebook = () =>
    (notebook ??= list()
      .then(buildNotebook)
      .catch((error) => {
        notebook = null // try again next time
        throw error
      }))
  const readNotebook = async (request) => {
    const fen = new URL(request.url, 'http://here').searchParams.get('fen')
    const book = await loadNotebook()
    return { size: book.size, moves: fen ? goodMovesFor(book, fen) : [] }
  }

  const readChampion = async () => {
    try {
      return JSON.parse(await readFile(championFile, 'utf8'))
    } catch (error) {
      if (error.code === 'ENOENT') return null // nobody has been crowned yet
      throw error
    }
  }

  const saveChampion = async (champion) => {
    if (!Number.isInteger(champion?.generation) || typeof champion.weights !== 'object') return 400
    await writeJson(championFile, champion)
    return 200
  }

  // One clue per line, so a new one can simply be added to the end.
  const readClues = async () => {
    let lines
    try {
      lines = (await readFile(cluesFile, 'utf8')).split('\n')
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw error
    }
    return lines.filter(Boolean).flatMap((line) => {
      try {
        return [JSON.parse(line)]
      } catch {
        console.warn('Skipping an unreadable clue')
        return []
      }
    })
  }

  const isPlayer = (player) =>
    player?.weights &&
    typeof player.weights === 'object' &&
    ['wins', 'draws', 'losses'].every((key) => Number.isInteger(player.score?.[key]))

  // Not safe to send twice: each POST adds another line. The website never retries it.
  const saveClue = async (clue) => {
    if (!Array.isArray(clue?.players) || clue.players.length < 2 || !clue.players.every(isPlayer)) return 400
    await mkdir(dirname(cluesFile), { recursive: true })
    await appendFile(cluesFile, `${JSON.stringify(clue)}\n`)
    return 200
  }

  const attach = (server) => {
    // Start on the notebook straight away, so the page doesn't wait for it.
    loadNotebook().catch((error) => console.error('Building the notebook:', error))
    server.middlewares.use('/api/games', handle(async () => (await list()).map(summarize), saveGame))
    server.middlewares.use('/api/champion', handle(readChampion, saveChampion))
    server.middlewares.use('/api/clues', handle(readClues, saveClue))
    server.middlewares.use('/api/notebook', handle(readNotebook, async () => 405))
  }
  return { name: 'game-archive', configureServer: attach, configurePreviewServer: attach }
}
