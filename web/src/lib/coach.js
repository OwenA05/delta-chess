// Reads your games, and works out what you can learn from them.
import { findOpening } from './book.js'
import { readableLine, readGame } from './game.js'
import { positionKey } from './position.js'
import { puzzleEnd } from './puzzle.js'
import { accuracy, rateMove, winChance } from './rating.js'
import { isEndgame } from './sacrifice.js'
import { balance, findTactic } from './tactics.js'

export const REPORT_VERSION = 4 // go up by one when reports change, so saved ones are redone
export const PHASES = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' }
const OPENING_MOVES = 10
const SHORTEST = 6 // games with fewer moves than this were called off

// --- Getting games in ---

const headersOf = (pgn) => Object.fromEntries([...pgn.matchAll(/^\[(\w+) "(.*)"\]\s*$/gm)].map(([, key, value]) => [key, value]))

function dateOf(headers) {
  const day = (headers.UTCDate ?? headers.Date ?? '').replaceAll('.', '-')
  const time = Date.parse(`${day}T${headers.UTCTime ?? '00:00:00'}Z`)
  return Number.isNaN(time) ? 0 : time
}

// The same game always gets the same id, whether it was downloaded or came from a file. So it
// comes from the players, the date and the moves. The sites write their links in several ways.
function idOf(headers, game) {
  const text = [headers.White, headers.Black, ...game.moves.map(({ san }) => san)].join(' ').toLowerCase()
  let [a, b] = [5381, 52711]
  for (const letter of text) {
    a = (Math.imul(a, 33) ^ letter.codePointAt(0)) >>> 0
    b = (Math.imul(b, 31) + letter.codePointAt(0)) >>> 0
  }
  return `${dateOf(headers)}-${a.toString(36)}${b.toString(36)}`
}

// Splits a file with many games in it. Other kinds of chess are left out.
export function readPgnFile(text) {
  const games = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split(/\n(?=\[Event ")/)
    .map((pgn) => ({ pgn: pgn.trim(), headers: headersOf(pgn) }))
    .filter(({ headers }) => headers.White && headers.Black)
  const normal = games.filter(({ headers }) => !headers.FEN && /^(standard|chess)?$/i.test(headers.Variant ?? ''))
  // Whoever is in the most games is probably you.
  const counts = new Map()
  for (const { headers } of normal) {
    for (const name of [headers.White, headers.Black]) counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  const players = [...counts].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }))
  return { games: normal, players, skipped: games.length - normal.length }
}

// The games one player played in a file, newest first, in the form `makeRecord` takes.
export const gamesOf = (file, name) =>
  file.games
    .filter(({ headers }) => headers.White === name || headers.Black === name)
    .map(({ pgn, headers }) => ({ pgn, color: headers.White === name ? 'w' : 'b', playedAt: dateOf(headers) }))
    .sort((a, b) => b.playedAt - a.playedAt)

// The form a game is saved in, or null if it can't be read or was called off.
export function makeRecord({ pgn, color, playedAt }) {
  let game
  try {
    game = readGame(pgn)
  } catch {
    return null
  }
  if (game.moves.length < SHORTEST) return null
  const headers = headersOf(pgn)
  return {
    id: idOf(headers, game),
    color,
    playedAt: playedAt || dateOf(headers),
    you: game[color === 'w' ? 'white' : 'black'],
    opponent: game[color === 'w' ? 'black' : 'white'],
    result: { '1-0': color === 'w' ? 'Won' : 'Lost', '0-1': color === 'b' ? 'Won' : 'Lost', '1/2-1/2': 'Draw' }[game.result] ?? 'Unfinished',
    pgn,
    lines: null, // Stockfish's lines for every position, once it's graded
    checks: {}, // a deeper look at positions that might make a puzzle
    report: null,
  }
}

// Turns up to `most` games into records, with breaks so the page doesn't freeze. Gives null
// if `stopped` says to stop.
export async function makeRecords(found, most, stopped) {
  const good = []
  for (const [i, game] of found.entries()) {
    if (good.length === most) break
    if (i % 10 === 0) {
      await new Promise((resolve) => setTimeout(resolve))
      if (stopped()) return null
    }
    const record = makeRecord(game)
    if (record) good.push(record)
  }
  return good
}

// --- Learning from one game ---

const phaseOf = (fen) => (isEndgame(fen) ? 'endgame' : Number(fen.split(' ')[5]) <= OPENING_MOVES ? 'opening' : 'middlegame')
const chanceFor = (color, line) => (color === 'w' ? winChance(line) : 1 - winChance(line))

// True if there's one right answer: every other move would be a mistake. Positions that are
// lost anyway, or still won with the second best move, don't count.
function hasOneAnswer(color, lines) {
  if (!lines?.[1]?.pv?.length) return false
  const [best, second] = lines.map((line) => chanceFor(color, line))
  return best >= 0.4 && second <= 0.8 && best - second >= 0.1
}

// Which tactic the mistake was about. You either missed one of your own, or let the other
// side have one. If it was both, go by how you stood afterwards.
function explain(move, before, after) {
  if (!/[nbrq]/i.test(move.before.split(' ')[0])) return { kind: 'pawnending', side: 'missed' }
  const them = other(move.color)
  const missed = findTactic(move.before, before[0])
  const allowed = findTactic(move.after, after[0], balance(move.before, them))
  const onlyPawn = missed === 'pawn' && allowed && allowed !== 'pawn'
  if (missed && !onlyPawn && (!allowed || chanceFor(move.color, after[0]) >= 0.5)) return { kind: missed, side: 'missed' }
  if (allowed) return { kind: allowed, side: 'allowed' }
  return { kind: 'quiet', side: 'missed' }
}

const other = (color) => (color === 'w' ? 'b' : 'w')

// True if your move let the other side win something, and there's one way to do it.
const hasOnePunishment = (move, before, after) =>
  hasOneAnswer(other(move.color), after) && explain(move, before, after).side === 'allowed'

// Places in a game worth a deeper look, because they might make a puzzle: before a mistake, to
// find the best move, and after it, to find out why it was bad.
export const puzzlePlaces = (record, game) =>
  game.moves.flatMap((move, i) => {
    if (move.color !== record.color) return []
    const [before, after] = [record.lines[i], record.lines[i + 1]]
    if (rateMove(move, game.moves[i - 1], before, after).loss < 0.1) return []
    return [...(hasOneAnswer(record.color, before) ? [i] : []), ...(hasOnePunishment(move, before, after) ? [i + 1] : [])]
  })

// Stockfish's line for punishing a mistake, if a deeper look agrees it's the only good one and
// that it really wins something.
function punishment(move, before, after, check) {
  if (!check || !hasOnePunishment(move, before, after)) return null
  const them = other(move.color)
  if (!hasOneAnswer(them, check) || check[0].pv[0] !== after[0].pv[0]) return null
  const { mate, gain } = puzzleEnd(move.after, check[0].pv, 0, balance(move.before, them))
  return mate || gain > 0 ? check[0] : null
}

// Everything the Coach tab needs to know about a graded game.
export function makeReport(record, game) {
  const { lines, color, checks } = record
  const opening = findOpening(game.moves)
  const phases = Object.fromEntries(Object.keys(PHASES).map((phase) => [phase, { moves: 0, mistakes: 0, losses: [] }]))
  const mistakes = []
  let left = null

  game.moves.forEach((move, i) => {
    if (i === opening.left) left = { ply: i, yours: move.color === color, san: move.san, fen: move.before }
    if (move.color !== color) return
    const { rating, loss } = rateMove(move, game.moves[i - 1], lines[i], lines[i + 1])
    if (i === opening.left) left.loss = loss
    const phase = phaseOf(move.before)
    phases[phase].moves++
    phases[phase].losses.push(Number(loss.toFixed(3)))
    if (loss < 0.1) return
    phases[phase].mistakes++

    const check = checks[i]
    const sure = check && hasOneAnswer(color, lines[i]) && hasOneAnswer(color, check) && check[0].pv[0] === lines[i][0].pv[0]
    const [best] = readableLine(move.before, lines[i][0].pv, 1)
    const [reply] = readableLine(move.after, lines[i + 1][0].pv, 1)
    mistakes.push({
      ply: i,
      fen: move.before,
      number: Number(move.before.split(' ')[5]),
      san: move.san,
      lan: move.lan,
      best: { san: best.san, lan: best.lan },
      reply: reply?.san,
      rating,
      loss: Number(loss.toFixed(3)),
      phase,
      ...explain(move, lines[i], lines[i + 1]),
      book: opening.book[i],
      previous: game.moves[i - 1]?.lan,
      puzzle: sure ? check[0] : null, // Stockfish's line and score for the puzzle
      after: move.after,
      punish: punishment(move, lines[i], lines[i + 1], checks[i + 1]), // the same, for the other side
    })
  })
  const { name, eco, ply } = opening
  return { version: REPORT_VERSION, opening: { name, eco, ply, left }, phases, mistakes }
}

// --- Learning from all of them ---

const sum = (list) => list.reduce((total, value) => total + value, 0)

// Every mistake, with the game it came from. The most costly are first.
export const allMistakes = (records) =>
  records
    .flatMap((record) => record.report.mistakes.map((mistake) => ({ ...mistake, record })))
    .sort((a, b) => b.loss - a.loss)

const FEWEST = 3 // moves needed before a part of one game says anything

// How well you played one game, or one part of it. Null if it was too short to tell.
export function gameAccuracy(record, phase) {
  const parts = phase ? [record.report.phases[phase]] : Object.values(record.report.phases)
  const losses = parts.flatMap((part) => part.losses)
  return losses.length >= FEWEST ? accuracy(losses) : null
}

// How well you play altogether.
export const totalAccuracy = (records) => accuracy(records.flatMap((record) => Object.values(record.report.phases).flatMap((part) => part.losses)))

// How each part of the game goes for you.
export function phaseStats(records) {
  return Object.keys(PHASES).map((phase) => {
    const parts = records.map((record) => record.report.phases[phase])
    const moves = sum(parts.map((part) => part.moves))
    const mistakes = sum(parts.map((part) => part.mistakes))
    return { phase, moves, mistakes, per100: moves ? (mistakes / moves) * 100 : null, accuracy: accuracy(parts.flatMap((part) => part.losses)) }
  })
}

// Groups mistakes by tactic, and by whether you missed it or let it happen. Sorted by the
// winning chances they cost you altogether.
export function findWeaknesses(mistakes) {
  const groups = new Map()
  for (const mistake of mistakes) {
    const key = `${mistake.kind}-${mistake.side}`
    if (!groups.has(key)) groups.set(key, { key, kind: mistake.kind, side: mistake.side, mistakes: [] })
    groups.get(key).mistakes.push(mistake)
  }
  return [...groups.values()]
    .map((group) => ({ ...group, cost: sum(group.mistakes.map(({ loss }) => loss)) }))
    .sort((a, b) => b.cost - a.cost)
}

// How each opening goes for you, the ones you play most first.
export function openingStats(records) {
  const groups = new Map()
  for (const record of records) {
    const family = record.report.opening.name?.split(':')[0] ?? 'No named opening'
    const key = `${record.color}${family}`
    if (!groups.has(key)) groups.set(key, { key, family, color: record.color, records: [] })
    groups.get(key).records.push(record)
  }
  return [...groups.values()]
    .map((group) => {
      const points = sum(group.records.map(({ result }) => ({ Won: 1, Draw: 0.5 })[result] ?? 0))
      return { ...group, score: points / group.records.length }
    })
    .sort((a, b) => b.records.length - a.records.length)
}

// The moves you leave the book with, the most common first.
export function bookExits(records) {
  const groups = new Map()
  for (const record of records) {
    const { left, name } = record.report.opening
    if (!left?.yours) continue
    const key = `${positionKey(left.fen)} ${left.san}`
    if (!groups.has(key)) groups.set(key, { key, name, ...left, color: record.color, records: [] })
    groups.get(key).records.push(record)
  }
  return [...groups.values()].sort((a, b) => b.records.length - a.records.length || b.loss - a.loss)
}

// --- Puzzles ---

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const WAITS = [10 * MINUTE, DAY, 4 * DAY] // how long until a missed puzzle comes back
const SOLVES_NEEDED = WAITS.length

// One puzzle for each position, even if you went wrong there in several games. There are two
// kinds. In one you find the best move. In the other, marked `why`, you play the other side and
// punish the move you made.
export function makePuzzles(mistakes) {
  const puzzles = new Map()
  const add = (id, mistake, extra) => {
    if (!puzzles.has(id)) puzzles.set(id, { ...mistake, ...extra, id, from: [] })
    puzzles.get(id).from.push(mistake)
  }
  for (const mistake of mistakes) {
    if (mistake.puzzle) add(positionKey(mistake.fen), mistake, { why: false })
    if (mistake.punish) add(`why ${positionKey(mistake.after)}`, mistake, { why: true, fen: mistake.after, puzzle: mistake.punish })
  }
  return [...puzzles.values()]
}

// 'new', 'again' (you missed it, and it will come back) or 'learned'.
export function puzzleState(progress) {
  if (!progress) return 'new'
  return progress.missed && progress.streak < SOLVES_NEEDED ? 'again' : 'learned'
}

// A puzzle solved the first time is done. A missed one comes back until you solve it three
// times in a row, with a longer wait each time.
export function answered(progress, solved, now = Date.now()) {
  const missed = (progress?.missed ?? 0) + (solved ? 0 : 1)
  const streak = solved ? (progress?.streak ?? 0) + 1 : 0
  return { missed, streak, seen: now, due: missed && streak < SOLVES_NEEDED ? now + WAITS[streak] : null }
}

// Missed puzzles that are due come first, then new ones. `early` also brings back ones that
// aren't due yet.
export function nextPuzzle(puzzles, progress, { early = false, now = Date.now(), not } = {}) {
  const choices = puzzles.filter(({ id }) => id !== not || puzzles.length === 1)
  const again = choices
    .filter(({ id }) => puzzleState(progress[id]) === 'again')
    .sort((a, b) => progress[a.id].due - progress[b.id].due)
  const due = again.find(({ id }) => progress[id].due <= now)
  return due ?? choices.find(({ id }) => !progress[id]) ?? (early ? again[0] : undefined) ?? null
}
