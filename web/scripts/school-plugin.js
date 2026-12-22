// Runs the lessons in the Delta tab: make lessons, train new eyes on them, then give those an exam.
// Each step is the same script you can run by hand. They run here and not in the page,
// so they carry on if the page is closed or reloaded.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { setPriority } from 'node:os'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { handle } from './api.js'
import { LESSON_BYTES } from './lesson-size.js'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))
const LESSONS_FILE = here('../../lessons/positions.bin')
const EYES_FILE = here('../src/lib/learned-eyes.json')
const PYTHON = here('../../.venv/bin/python')

const SIZES = [64, 128, 256, 512]
const MOST_LESSONS = 20_000_000
const EXAM_GAMES = 400
const FEWEST_LESSONS = 100_000 // too few to learn from would only waste the lessons we have

class Stopped extends Error {}

function createSchool() {
  let state = { status: 'idle', results: [] }
  let child = null

  // Runs one script until it ends. `state.progress` follows along.
  const run = (step, size, command, args) =>
    new Promise((resolve, reject) => {
      Object.assign(state, { step, size, progress: {}, stepBegan: Date.now() })
      let complaint = ''
      child = spawn(command, args, {
        cwd: here('../..'),
        env: { ...process.env, REPORT: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      child.once('spawn', () => setPriority(child.pid, 10)) // let everything else go first
      createInterface({ input: child.stdout }).on('line', (line) => {
        if (line.startsWith('@')) Object.assign(state.progress, JSON.parse(line.slice(1)))
      })
      createInterface({ input: child.stderr }).on('line', (line) => {
        if (line.trim()) complaint = line.trim()
      })
      child.once('error', (error) => reject(error))
      child.once('close', (code) => {
        child = null
        if (state.status === 'stopping') reject(new Stopped())
        else if (code) reject(new Error(complaint || `The script ended with code ${code}.`))
        else resolve(state.progress)
      })
    })

  const runAll = async ({ lessons, sizes, openingStarts }) => {
    if (lessons) await run('lessons', null, process.execPath, [here('make-lessons.js'), String(lessons)])
    for (const size of sizes) {
      const { offBy, before } = await run('training', size, PYTHON, [here('../../train_eyes.py'), '--hidden', String(size)])
      const { score, passed } = await run('exam', size, process.execPath, [
        here('exam.js'),
        String(EXAM_GAMES),
        ...(openingStarts ? ['openings'] : []),
      ])
      state.results.push({ size, offBy, before, score, passed })
    }
  }

  const start = ({ lessons, sizes, openingStarts = false }) => {
    const fine =
      typeof openingStarts === 'boolean' &&
      Number.isInteger(lessons) &&
      lessons >= 0 &&
      lessons <= MOST_LESSONS &&
      Array.isArray(sizes) &&
      sizes.length > 0 &&
      sizes.every((size, i) => SIZES.includes(size) && sizes.indexOf(size) === i)
    if (!fine) return 400
    if (child || state.status === 'running') return 409
    if (!lessons && !existsSync(LESSONS_FILE)) return 400
    state = { status: 'running', lessons, sizes, openingStarts, results: [] }
    runAll({ lessons, sizes, openingStarts }).then(
      () => (state.status = 'done'),
      (error) => {
        state.status = error instanceof Stopped ? 'stopped' : 'failed'
        if (state.status === 'failed') state.error = error.message
      },
    )
    return 200
  }

  const act = (request) => {
    if (request?.action === 'start') return start(request)
    if (!child || state.status !== 'running') return 409
    if (request?.action === 'stop') {
      state.status = 'stopping'
      child.kill()
      return 200
    }
    // Enough lessons: save the ones made so far and go on to the next step.
    if (request?.action === 'enough' && state.step === 'lessons' && state.progress.made >= FEWEST_LESSONS) {
      child.kill('SIGUSR2')
      return 200
    }
    return 400
  }

  const read = async () => {
    const eyes = JSON.parse(await readFile(EYES_FILE, 'utf8'))
    const saved = await stat(LESSONS_FILE).catch(() => null)
    const { stepBegan, ...rest } = state
    const part = state.progress?.part ?? 0
    return {
      ...rest,
      // Too early on, a guess would be wildly wrong.
      msLeft: state.status === 'running' && part > 0.01 ? ((Date.now() - stepBegan) * (1 - part)) / part : null,
      eyes: { lessons: eyes.lessons, size: eyes.hidden },
      canStopEarly: state.step === 'lessons' && state.progress.made >= FEWEST_LESSONS,
      savedLessons: saved ? Math.floor(saved.size / LESSON_BYTES) : 0,
    }
  }

  process.on('exit', () => child?.kill())
  return { read, act }
}

export default function schoolPlugin() {
  // Vite restarts itself when its settings change. Keep hold of any work in progress.
  const school = (globalThis.deltaSchool ??= createSchool())
  const attach = (server) => {
    server.middlewares.use('/api/school', handle(school.read, school.act))
  }
  return { name: 'school', configureServer: attach, configurePreviewServer: attach }
}
