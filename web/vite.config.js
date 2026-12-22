import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import archivePlugin from './scripts/archive-plugin.js'
import coachPlugin from './scripts/coach-plugin.js'
import puzzlesPlugin from './scripts/puzzles-plugin.js'
import schoolPlugin from './scripts/school-plugin.js'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  // Finished games go in ../games, the champion Delta in ../champion.json,
  // and what its variants taught us in ../clues.jsonl. The environment variables point tests somewhere else.
  plugins: [
    react(),
    archivePlugin(
      process.env.GAMES_DIR ?? here('../games'),
      process.env.CHAMPION_FILE ?? here('../champion.json'),
      process.env.CLUES_FILE ?? here('../clues.jsonl'),
    ),
    // Your own games from Lichess and Chess.com, for the Coach tab.
    coachPlugin(process.env.COACH_DIR ?? here('../coach')),
    // Your rating in the Puzzles tab.
    puzzlesPlugin(process.env.PUZZLES_DIR ?? here('../puzzles')),
    schoolPlugin(),
    // So the page notices when a sound is added or swapped.
    { name: 'watch-sounds', configureServer: (server) => void server.watcher.add(here('../gamesounds')) },
  ],
  // Delta's workers load its brain in separate pieces, which needs the modern format.
  worker: { format: 'es' },
  server: {
    // The review tab opens ../game.pgn by default, and sounds are in ../gamesounds. Both sit
    // outside this folder.
    fs: { allow: [here('.'), here('../game.pgn'), here('../gamesounds')] },
  },
})
