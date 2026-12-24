// Stands in for the server when the website is only files. Everything is kept in the browser's
// own database, and answered in the same form as the plugins in the scripts folder.
import champion from '../../../champion.json'
import { summarize } from './summary.js'

const STORES = ['games', 'coach-games', 'coach-puzzles', 'puzzles-seen', 'climb']

let opening
const open = () =>
  (opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('delta-chess', 1)
    request.onupgradeneeded = () => STORES.forEach((name) => request.result.createObjectStore(name))
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(new Error("This browser can't save anything here."))
  }))

// Does something with a few stores, all or nothing. Resolves to what `work` asked for.
async function use(names, mode, work) {
  const database = await open()
  return new Promise((resolve, reject) => {
    const job = database.transaction(names, mode)
    const request = work(...names.map((name) => job.objectStore(name)))
    job.oncomplete = () => resolve(request?.result)
    job.onerror = job.onabort = () => reject(new Error("The browser couldn't save that."))
  })
}
const everything = (name) => use([name], 'readonly', (store) => store.getAll())
const keys = (name) => use([name], 'readonly', (store) => store.getAllKeys())
const put = (name, key, value) => use([name], 'readwrite', (store) => store.put(value, key))

const ANSWERS = {
  champion: async () => champion,
  // The notebook is made from training games, and there are none here.
  notebook: async () => ({ size: 0, moves: [] }),

  games: async (game) => {
    if (game) return put('games', game.id, game)
    return (await everything('games')).map(summarize)
  },

  coach: async (data) => {
    if (data?.startOver) return void (await use(['coach-games', 'coach-puzzles'], 'readwrite', (games, puzzles) => void (games.clear(), puzzles.clear())))
    if (data?.game) return put('coach-games', data.game.id, data.game)
    if (data?.puzzle) return put('coach-puzzles', data.puzzle.id, data.puzzle.progress)
    const [games, ids, progress] = await Promise.all([everything('coach-games'), keys('coach-puzzles'), everything('coach-puzzles')])
    return { games, puzzles: Object.fromEntries(ids.map((id, i) => [id, progress[i]])) }
  },

  puzzles: async (data) => {
    if (data) {
      return use(['climb', 'puzzles-seen'], 'readwrite', (climb, seen) => {
        if (data.seen) seen.put(true, data.seen)
        climb.put(data.climb, 'climb')
      })
    }
    const [[climb = null], seen] = await Promise.all([everything('climb'), keys('puzzles-seen')])
    return { climb, seen }
  },
}

export const answer = (path, data) => ANSWERS[path.split('?')[0]](data)
