import { useEffect, useRef, useState } from 'react'
import { savedSite, savedUsername, saveChoice, SITES } from '../lib/online.js'

// The last list, kept because opening a game starts this box afresh.
let lastSearch = null

// Finds your recent games on Lichess or Chess.com. Calls onPick with a PGN and your color.
export default function OnlineGames({ onPick }) {
  const [site, setSite] = useState(savedSite)
  const [username, setUsername] = useState(() => savedUsername(savedSite()))
  const [search, setSearch] = useState(lastSearch) // { site, username, games, note }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const request = useRef(null)
  useEffect(() => () => request.current?.abort(), [])

  const chooseSite = (next) => {
    request.current?.abort()
    setBusy(false)
    setError(null)
    setSite(next)
    setUsername(savedUsername(next))
  }

  const find = async (event) => {
    event.preventDefault()
    const name = username.trim()
    if (!name) return
    request.current?.abort()
    const { signal } = (request.current = new AbortController())
    setBusy(true)
    setError(null)
    try {
      const found = await SITES[site].find(name, signal)
      if (signal.aborted) return
      saveChoice(site, name)
      lastSearch = { site, username: name, ...found }
      setSearch(lastSearch)
    } catch (problem) {
      if (signal.aborted) return
      setSearch(null)
      setError(problem.message)
    }
    setBusy(false)
  }

  const shown = !busy && search?.site === site ? search : null

  return (
    <div className="online">
      <form onSubmit={find}>
        <div className="sites" role="group" aria-label="Where to look">
          {Object.entries(SITES).map(([key, { label }]) => (
            <button key={key} type="button" aria-pressed={site === key} onClick={() => chooseSite(key)}>{label}</button>
          ))}
        </div>
        <input
          type="text"
          aria-label={`${SITES[site].label} username`}
          placeholder={`${SITES[site].label} username`}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          value={username}
          onChange={(event) => setUsername(event.target.value)}
        />
        <button className="primary" disabled={busy || !username.trim()}>{busy ? 'Looking…' : 'Find my games'}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {shown?.note && <p className="line">{shown.note}</p>}
      {shown && !shown.games.length && <p className="line">No recent games found for {shown.username}.</p>}
      {shown?.games.length > 0 && (
        <ul aria-label={`Recent games of ${shown.username}`}>
          {shown.games.map((game) => (
            <li key={game.id}>
              <button
                type="button"
                onClick={() => {
                  try {
                    onPick(game.pgn, game.color)
                  } catch {
                    setError("That game couldn't be opened.")
                  }
                }}
              >
                <span>
                  <strong className={game.result.toLowerCase()}>{game.result}</strong> vs {game.opponent.name}
                  {game.opponent.rating && <span className="muted"> {game.opponent.rating}</span>}
                </span>
                <span className="muted">
                  {new Date(game.playedAt).toLocaleDateString([], { dateStyle: 'medium' })} · {game.time} · {game.color === 'w' ? 'White' : 'Black'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
