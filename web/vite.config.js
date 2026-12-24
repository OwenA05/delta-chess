import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import archivePlugin from './scripts/archive-plugin.js'
import coachPlugin from './scripts/coach-plugin.js'
import puzzlesPlugin from './scripts/puzzles-plugin.js'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig(({ command }) => ({
  // So the built website also works in a folder of a web host, like name.github.io/delta-chess.
  base: command === 'build' ? './' : '/',
  // The environment variables point tests somewhere else. scripts/storage.js has more of them.
  plugins: [
    react(),
    archivePlugin(),
    // Your own games from Lichess and Chess.com, for the Coach tab.
    coachPlugin(process.env.COACH_DIR ?? here('../coach')),
    // Your rating in the Puzzles tab.
    puzzlesPlugin(process.env.PUZZLES_DIR ?? here('../puzzles')),
    // So the page notices when a sound is added or swapped.
    { name: 'watch-sounds', configureServer: (server) => void server.watcher.add(here('../gamesounds')) },
  ],
  // Delta's workers load its brain in separate pieces, which needs the modern format.
  worker: { format: 'es' },
  server: {
    // The sounds sit outside this folder.
    fs: { allow: [here('.'), here('../gamesounds')] },
  },
}))
