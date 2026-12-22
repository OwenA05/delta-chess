// Lets the Puzzles tab save your rating, and remember which puzzles you've had. Both go in one
// folder on this computer: climb.json, and seen.txt with a puzzle on each line.
import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { handle } from './api.js'

const ID = /^\w{1,20}$/

export default function puzzlesPlugin(folder) {
  const climbFile = join(folder, 'climb.json')
  const seenFile = join(folder, 'seen.txt')

  const read = async (file) => {
    try {
      return await readFile(file, 'utf8')
    } catch (error) {
      if (error.code === 'ENOENT') return ''
      throw error
    }
  }

  const load = async () => {
    const [climb, seen] = await Promise.all([read(climbFile), read(seenFile)])
    return { climb: climb ? JSON.parse(climb) : null, seen: seen.split('\n').filter(Boolean) }
  }

  // `seen` is the puzzle that was just played, if one was.
  const save = async ({ climb, seen }) => {
    if (!Number.isFinite(climb?.rating) || (seen !== undefined && !ID.test(seen))) return 400
    await mkdir(folder, { recursive: true })
    // Keeps git away from this folder, even if the main .gitignore changes one day.
    await writeFile(join(folder, '.gitignore'), '*\n')
    if (seen) await appendFile(seenFile, `${seen}\n`)
    // Written beside the file and swapped in, so a crash can't leave half of it behind.
    await writeFile(`${climbFile}.tmp`, JSON.stringify(climb))
    await rename(`${climbFile}.tmp`, climbFile)
    return 200
  }

  // One at a time, so two saves in a row can't overwrite each other.
  let last = Promise.resolve()
  const saveInTurn = (data) => (last = last.catch(() => {}).then(() => save(data ?? {})))

  const attach = (server) => void server.middlewares.use('/api/puzzles', handle(load, saveInTurn))
  return { name: 'puzzles', configureServer: attach, configurePreviewServer: attach }
}
