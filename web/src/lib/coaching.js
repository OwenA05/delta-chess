// Keeps your own games for the Coach tab, and has Stockfish grade them one at a time.
import { useEffect, useMemo, useRef, useState } from 'react'
import { analyseGame } from './analysis.js'
import { loadBook } from './book.js'
import { answered, makeReport, puzzlePlaces, REPORT_VERSION } from './coach.js'
import { Engine } from './engine.js'
import { readGame } from './game.js'
import { sameName } from './me.js'

const CHECK_DEPTH = 20 // how hard to look before something becomes a puzzle
const LINE_LENGTH = 12

const trim = (lines) => lines.map((line) => ({ ...line, pv: line.pv.slice(0, LINE_LENGTH) }))

async function request(data) {
  const response = await fetch('/api/coach', data && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!response.ok) throw new Error(`The site answered with error ${response.status}.`)
  return response.json()
}

// Grades one game, or only redoes its report if it was graded before. Returns a function that
// cancels it.
function grade(record, onProgress, onDone, onError) {
  const game = readGame(record.pgn)
  let cancelled = false
  let checker = null

  const check = async (lines) => {
    const graded = { ...record, lines: lines.map(trim), checks: { ...record.checks } }
    try {
      const places = puzzlePlaces(graded, game).filter((place) => !graded.checks[place])
      if (places.length) {
        checker = new Engine()
        await checker.start()
        for (const place of places) graded.checks[place] = trim(await checker.analyse(game.fens[place], CHECK_DEPTH))
        checker.stop()
      }
      await loadBook()
      if (!cancelled) onDone({ ...graded, report: makeReport(graded, game) })
    } catch (error) {
      checker?.stop()
      if (!cancelled) onError(error)
    }
  }

  if (record.lines) check(record.lines)
  const stop = record.lines ? () => {} : analyseGame(
    game,
    (lines) => {
      const done = lines.filter(Boolean).length
      onProgress(done / lines.length)
      if (done === lines.length) check(lines)
    },
    onError,
  )
  return () => {
    cancelled = true
    stop()
    checker?.stop()
  }
}

// `name` is who you are. Only that player's games are used, and the rest stay saved.
export function useCoaching(name) {
  const [everyone, setGames] = useState([])
  const newest = useRef(everyone)
  newest.current = everyone
  // A game you added under another name has yours in `player`.
  const isYours = (record) => !name || sameName(record.you.name, name) || sameName(record.player, name)
  const games = useMemo(() => everyone.filter(isYours), [everyone, name])
  const [progress, setProgress] = useState({}) // how each puzzle is going
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(null)
  const [paused, setPaused] = useState(() => localStorage.getItem('coach-paused') === 'yes')
  const [part, setPart] = useState(0) // how much of the current game is graded, 0 to 1

  const speed = useRef({ games: 0, ms: 0 }) // how long grading takes, to guess when it's done

  const save = (data) => request(data).catch(() => setError("That couldn't be saved. Check the site is still running, then reload the page."))
  const put = (records) => {
    setGames((all) => {
      const fresh = new Map(records.map((record) => [record.id, record]))
      return [...all.filter(({ id }) => !fresh.has(id)), ...records].sort((a, b) => b.playedAt - a.playedAt)
    })
  }

  useEffect(() => {
    request()
      .then((saved) => {
        put(saved.games.map((record) => (record.report?.version === REPORT_VERSION ? record : { ...record, report: null })))
        setProgress(saved.puzzles)
        setLoaded(true)
      })
      .catch((problem) => setError(`Couldn't open your saved games. ${problem.message}`))
  }, [])

  // Finish one game before starting another, even if newer ones arrive.
  const gradingId = useRef(null)
  const waiting = games.filter((record) => !record.report)
  const grading = paused || error ? undefined : (waiting.find(({ id }) => id === gradingId.current) ?? waiting[0])
  gradingId.current = grading?.id
  useEffect(() => {
    if (!grading) return
    setPart(0)
    const started = Date.now()
    return grade(
      grading,
      setPart,
      (record) => {
        speed.current.games++
        speed.current.ms += Date.now() - started
        put([record])
        save({ game: record })
      },
      (problem) => setError(`Grading stopped. ${problem.message} Reload the page to try again.`),
    )
  }, [grading?.id])

  const graded = useMemo(() => games.filter((record) => record.report), [games])

  return {
    games,
    graded,
    progress,
    loaded,
    error,
    paused,
    grading: Boolean(grading),
    part,
    waiting: waiting.length,
    minutesLeft: grading && speed.current.games >= 2 ? Math.ceil((speed.current.ms / speed.current.games) * waiting.length / 60_000) : null,
    pause: (next) => {
      localStorage.setItem('coach-paused', next ? 'yes' : 'no')
      setPaused(next)
    },
    // Returns how many of these games are new.
    add: async (records) => {
      const known = new Map(newest.current.map((record) => [record.id, record]))
      const fresh = [...new Map(records.map((record) => [record.id, known.get(record.id) ?? record])).values()]
        .filter((record) => !known.has(record.id) || !isYours(record))
        .map((record) => (isYours(record) ? record : { ...record, player: name }))
      for (const record of fresh) await request({ game: record })
      put(fresh)
      return fresh.length
    },
    answer: (id, solved) => {
      const next = answered(progress[id], solved)
      setProgress((all) => ({ ...all, [id]: next }))
      save({ puzzle: { id, progress: next } })
    },
    startOver: async () => {
      await request({ startOver: true })
      setGames([])
      setProgress({})
    },
  }
}
