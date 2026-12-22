// Lets the website save finished games as files, and read what Delta has learned.
import { readFile } from 'node:fs/promises'
import { addToNotebook, goodMovesFor } from '../src/lib/notebook.js'
import { summarize } from '../src/lib/summary.js'
import { handle } from './api.js'
import { openStorage } from './storage.js'

const EYES_FILE = new URL('../src/lib/learned-eyes.json', import.meta.url)

export default function archivePlugin() {
  const storage = openStorage()

  const saveGame = async (game) => {
    // The id becomes a file name, so only allow harmless characters.
    if (!/^[\w-]{1,80}$/.test(game?.id) || typeof game.pgn !== 'string') return 400
    await storage.saveGame(game)
    // The game is saved either way. If the notebook couldn't be built, it's rebuilt later.
    if (notebook) await notebook.then((book) => learn(book, game), () => {})
    return 200
  }

  // Delta's notebook, built from every graded game when the server starts, then kept
  // up to date as graded games are saved. The page asks about one position at a time,
  // because the whole notebook is too big to send.
  let notebook = null
  const learned = new Set() // ids of the games that are in it
  const learn = (book, game) => {
    if (!game.grades) return
    addToNotebook(book, game.grades)
    learned.add(game.id)
  }
  // Also finds the games that `npm run train` has added since last time.
  const refresh = async (book) => {
    for (const game of await storage.readGames((id) => !learned.has(id))) learn(book, game)
    return book
  }
  const loadNotebook = () =>
    (notebook ??= refresh(new Map()).catch((error) => {
      notebook = null // try again next time
      learned.clear()
      throw error
    }))
  const readNotebook = async (request) => {
    const fen = new URL(request.url, 'http://here').searchParams.get('fen')
    const book = await loadNotebook()
    if (fen) return { size: book.size, moves: goodMovesFor(book, fen) }
    // The page asks this when it opens.
    await refresh(book)
    return { size: book.size, moves: [] }
  }

  const readEyes = async () => ({ lessons: JSON.parse(await readFile(EYES_FILE, 'utf8')).lessons })
  const readOnly = async () => 405

  const attach = (server) => {
    // Start on the notebook straight away, so the page doesn't wait for it.
    loadNotebook().catch((error) => console.error('Building the notebook:', error))
    server.middlewares.use('/api/games', handle(async () => (await storage.readGames()).map(summarize), saveGame))
    server.middlewares.use('/api/champion', handle(storage.readChampion, readOnly))
    server.middlewares.use('/api/eyes', handle(readEyes, readOnly))
    server.middlewares.use('/api/notebook', handle(readNotebook, readOnly))
  }
  return { name: 'game-archive', configureServer: attach, configurePreviewServer: attach }
}
