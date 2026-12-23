// Finds games on Lichess and Chess.com. Both share public games without a login, so the
// only thing sent to them is a username or a game's id, and only when you ask.

const MOST_GAMES = 20
const MOST_MONTHS = 60 // how far back to look on Chess.com

export const SITES = {
  lichess: { label: 'Lichess', find: findOnLichess, links: true },
  chesscom: { label: 'Chess.com', find: findOnChessCom },
}

// The last tab of the game picker and the usernames, remembered by the browser.
export function savedSite() {
  const site = localStorage.getItem('games-site')
  return site in SITES ? site : 'delta'
}
export const saveSite = (site) => localStorage.setItem('games-site', site)
export const savedUsername = (site) => localStorage.getItem(`username-${site}`) ?? ''
export const saveUsername = (site, username) => localStorage.setItem(`username-${site}`, username)
const same = (a, b) => Boolean(a && b) && a.toLowerCase() === b.toLowerCase()

async function ask(site, url, { missing, ...options }) {
  let response
  try {
    response = await fetch(url, options)
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error(`Couldn't reach ${site}. Check your internet connection and try again.`)
  }
  if (response.status === 404) throw Object.assign(new Error(missing), { missing: true })
  if (response.status === 429) throw new Error(`${site} is busy. Wait a minute and try again.`)
  if (!response.ok) throw new Error(`${site} answered with error ${response.status}. Try again later.`)
  return response
}

// "5+3" for five minutes and three extra seconds a move, or just "5" with no extra seconds.
function clockText(seconds, extra) {
  const start = seconds < 60 ? `${seconds}s` : `${Number((seconds / 60).toFixed(1))}`
  return extra ? `${start}+${extra}` : start
}
const daysText = (days) => `${days} ${days === 1 ? 'day' : 'days'} a move`

// Every game found looks like this, whichever site it's from. `color` is your side.
const entry = ({ username, white, black, winner, ...rest }) => {
  const color = same(black.name, username) ? 'b' : 'w'
  return {
    ...rest,
    color,
    you: color === 'w' ? white : black,
    opponent: color === 'w' ? black : white,
    result: !winner ? 'Draw' : winner === color ? 'Won' : 'Lost',
  }
}

// Returns the newest games first, as { games, note }, where `note` says if something is missing from the list.
async function findOnLichess(username, signal, most = MOST_GAMES) {
  try {
    return { games: await lichessList(username, signal, most) }
  } catch (error) {
    if (!error.missing) throw error
  }
  // Sometimes Lichess answers "not found" here even for real players. Their newest game
  // has its own address, which also tells us if the player is real.
  const response = await ask('Lichess', `https://lichess.org/api/user/${encodeURIComponent(username)}/current-game?pgnInJson=true`, {
    signal,
    headers: { Accept: 'application/json' },
    missing: `Lichess has no games for a player called "${username}".`,
  })
  const game = await response.json()
  return {
    games: ['created', 'started'].includes(game.status) ? [] : lichessEntries([game], username),
    note: "Only the newest game. Paste a link for others.",
  }
}

async function lichessList(username, signal, most) {
  const options = new URLSearchParams({
    max: most,
    pgnInJson: true,
    clocks: true, // the time left after every move
    perfType: 'ultraBullet,bullet,blitz,rapid,classical,correspondence', // no variants
  })
  const response = await ask('Lichess', `https://lichess.org/api/games/user/${encodeURIComponent(username)}?${options}`, {
    signal,
    headers: { Accept: 'application/x-ndjson' }, // one game on each line
    missing: `Lichess has no player called "${username}".`,
  })
  const lines = (await response.text()).split('\n').filter(Boolean)
  return lichessEntries(lines.flatMap(readLine), username).slice(0, most)
}

// The sites' answers come from outside, so a game that isn't shaped as expected is skipped
// instead of breaking the whole list.
function readLine(line) {
  try {
    return [JSON.parse(line)]
  } catch {
    return []
  }
}
const isObject = (value) => typeof value === 'object' && value !== null

function lichessEntries(games, username) {
  const player = ({ user, rating, aiLevel }) => ({
    name: user?.name ?? (aiLevel ? `Stockfish level ${aiLevel}` : 'Anonymous'),
    rating,
  })
  return games
    .filter((game) => isObject(game) && game.variant === 'standard' && game.moves && typeof game.id === 'string' && typeof game.pgn === 'string')
    .filter((game) => isObject(game.players?.white) && isObject(game.players?.black))
    .map((game) =>
      entry({
        username,
        id: game.id,
        pgn: game.pgn,
        playedAt: game.createdAt,
        time: game.clock ? clockText(game.clock.initial, game.clock.increment) : game.daysPerTurn ? daysText(game.daysPerTurn) : null,
        white: player(game.players.white),
        black: player(game.players.black),
        winner: game.winner?.[0],
      }),
    )
}

// Chess.com hands out games a month at a time, so start from the newest month.
async function findOnChessCom(username, signal, most = MOST_GAMES) {
  const missing = `Chess.com has no player called "${username}".`
  const get = async (url) => (await ask('Chess.com', url, { signal, missing })).json()
  const { archives } = await get(
    `https://api.chess.com/pub/player/${encodeURIComponent(username.toLowerCase())}/games/archives`,
  )
  if (!Array.isArray(archives)) throw new Error("Chess.com sent something unexpected. Try again later.")
  // Each month is a link from Chess.com's answer. Only ever follow links back to Chess.com.
  const months = archives.filter((month) => typeof month === 'string' && month.startsWith('https://api.chess.com/pub/player/'))
  const found = []
  for (const month of months.slice(-MOST_MONTHS).reverse()) {
    const { games } = await get(month)
    if (!Array.isArray(games)) continue
    const usable = games.filter(
      (game) =>
        isObject(game) && game.rules === 'chess' && typeof game.pgn === 'string' && typeof game.url === 'string' &&
        Number.isFinite(game.end_time) && isObject(game.white) && isObject(game.black),
    )
    found.push(...usable.sort((a, b) => b.end_time - a.end_time))
    if (found.length >= most) break
  }
  const time = (control) => {
    if (typeof control !== 'string') return null
    const [, days] = control.split('/') // "1/86400" is one move a day
    if (days) return daysText(Number(days) / 86400)
    const [seconds, extra = 0] = control.split('+').map(Number)
    return clockText(seconds, extra)
  }
  const player = ({ username: name, rating }) => ({ name, rating })
  const games = found.slice(0, most).map((game) =>
    entry({
      username,
      id: game.url,
      pgn: game.pgn,
      playedAt: game.end_time * 1000,
      time: time(game.time_control),
      white: player(game.white),
      black: player(game.black),
      winner: game.white.result === 'win' ? 'w' : game.black.result === 'win' ? 'b' : undefined,
    }),
  )
  return { games }
}

// Reads links like lichess.org/q7ZvsdUF/black. Links copied while playing have four more
// letters. Returns null for anything else.
export function readLichessLink(text) {
  const link = text.trim().match(/^(?:https?:\/\/)?(?:www\.)?lichess\.org\/(?:game\/export\/)?(\w{8})(?:\w{4})?(?:\/(white|black))?\/?(?:[?#]\S*)?$/)
  return link && { id: link[1], color: link[2]?.[0] }
}

export async function fetchLichessGame(id, signal) {
  const response = await ask('Lichess', `https://lichess.org/game/export/${id}`, {
    signal,
    headers: { Accept: 'application/x-chess-pgn' },
    missing: "Lichess can't find that game. Check the link and try again.",
  })
  return response.text()
}
