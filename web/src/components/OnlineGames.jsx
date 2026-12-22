import { useContext, useEffect, useRef, useState } from 'react'
import { Me } from '../lib/me.js'
import { fetchLichessGame, readLichessLink, savedUsername, saveUsername, SITES } from '../lib/online.js'
import Icon from './Icon.jsx'
import Outcome from './Outcome.jsx'

// The last list from each site, kept because opening a game starts this box afresh.
const lastSearches = {}
const MOST_SHOWN = 20

// Finds your recent games on one site. Calls onPick with a PGN and your color.
export default function OnlineGames({ site, onPick }) {
  const { label, find, links } = SITES[site]
  const { me, found: yours } = useContext(Me)
  const isMine = me?.site === site
  const [text, setText] = useState(() => (isMine ? me.name : savedUsername(site)))
  const [searched, setSearch] = useState(isMine ? undefined : lastSearches[site]) // { username, games, note }
  // Your own games are here already, until you look for someone else.
  const search = searched === undefined && isMine && yours ? { username: me.name, note: yours.note, games: yours.games.slice(0, MOST_SHOWN) } : searched
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const request = useRef(null)
  useEffect(() => () => request.current?.abort(), [])

  const open = (pgn, color) => {
    try {
      onPick(pgn, color)
    } catch {
      setError("That game couldn't be opened.")
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    const typed = text.trim()
    const link = links && readLichessLink(typed)
    request.current?.abort()
    const { signal } = (request.current = new AbortController())
    setBusy(true)
    setError(null)
    try {
      if (link) {
        const pgn = await fetchLichessGame(link.id, signal)
        if (!signal.aborted) open(pgn, link.color)
      } else {
        const found = await find(typed, signal)
        if (signal.aborted) return
        if (!isMine) saveUsername(site, typed)
        lastSearches[site] = { username: typed, ...found }
        setSearch(lastSearches[site])
      }
    } catch (problem) {
      if (signal.aborted) return
      if (!link) setSearch(null)
      setError(problem.message)
    }
    setBusy(false)
  }

  const what = links ? 'Username or game link' : 'Username'
  return (
    <div className="online">
      <form onSubmit={submit}>
        <input
          type="text"
          aria-label={`${label}: ${what.toLowerCase()}`}
          placeholder={links ? 'Name or link' : what}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button className="primary" disabled={busy || !text.trim()}>{busy ? 'Looking…' : 'Find'}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {search?.note && <p className="line">{search.note}</p>}
      {search && !search.games.length && <p className="line">No games</p>}
      {search?.games.length > 0 && (
        <ul aria-label={`Recent games of ${search.username}`}>
          {search.games.map((game) => (
            <li key={game.id}>
              <button type="button" onClick={() => open(game.pgn, game.color)}>
                <Outcome result={game.result.toLowerCase()} color={game.color} />
                <span>
                  <strong>{game.opponent.name}</strong>
                  {game.opponent.rating && <span className="muted"> {game.opponent.rating}</span>}
                </span>
                <span className="muted">
                  {new Date(game.playedAt).toLocaleDateString([], { dateStyle: 'medium' })}
                  {game.time && <span className="clock" role="img" aria-label={`Clock: ${game.time}`}><Icon name="clock" size={14} />{game.time}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
