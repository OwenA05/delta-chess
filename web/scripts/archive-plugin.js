// Lets the website save things as files: one JSON file per finished game, one for the
// champion Delta, and one for the clues its variants leave behind.
import { addToNotebook, goodMovesFor } from '../src/lib/notebook.js'
import { summarize } from '../src/lib/summary.js'
import { handle } from './api.js'
import { openStorage } from './storage.js'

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

  const saveChampion = async (champion) => {
    if (!Number.isInteger(champion?.generation) || typeof champion.weights !== 'object') return 400
    return (await storage.saveChampion(champion)) ? 200 : 409
  }

  const isPlayer = (player) =>
    player?.weights &&
    typeof player.weights === 'object' &&
    ['wins', 'draws', 'losses'].every((key) => Number.isInteger(player.score?.[key]))

  // Not safe to send twice: each POST adds another line. The website never retries it.
  const saveClue = async (clue) => {
    if (!Array.isArray(clue?.players) || clue.players.length < 2 || !clue.players.every(isPlayer)) return 400
    await storage.saveClue(clue)
    return 200
  }

  const attach = (server) => {
    // Start on the notebook straight away, so the page doesn't wait for it.
    loadNotebook().catch((error) => console.error('Building the notebook:', error))
    server.middlewares.use('/api/games', handle(async () => (await storage.readGames()).map(summarize), saveGame))
    server.middlewares.use('/api/champion', handle(storage.readChampion, saveChampion))
    server.middlewares.use('/api/clues', handle(storage.readClues, saveClue))
    server.middlewares.use('/api/notebook', handle(readNotebook, async () => 405))
  }
  return { name: 'game-archive', configureServer: attach, configurePreviewServer: attach }
}
