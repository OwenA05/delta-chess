import { useEffect, useRef, useState } from 'react'
import { gamesOf, makeRecord, readPgnFile } from '../lib/coach.js'
import { savedUsername, saveUsername, SITES } from '../lib/online.js'

const AMOUNTS = [50, 100, 200, 500]
const spare = (most) => Math.ceil(most * 1.3) + 5 // some games turn out to be too short
const breathe = () => new Promise((resolve) => setTimeout(resolve))
const count = (number, word = 'game') => `${number} ${word}${number === 1 ? '' : 's'}`

// Gets your games from a chess site or a file, and hands them to the coach.
export default function AddGames({ coaching, first, onAdded }) {
  const [site, setSite] = useState(() => (!savedUsername('lichess') && savedUsername('chesscom') ? 'chesscom' : 'lichess'))
  const [name, setName] = useState(() => savedUsername(site))
  const [amount, setAmount] = useState(50)
  const [busy, setBusy] = useState(null) // what's happening right now
  const [message, setMessage] = useState(null)
  const [error, setError] = useState(null)
  const [file, setFile] = useState(null) // a file that's been read, until you say who you are
  const [player, setPlayer] = useState('')
  const request = useRef(null)
  useEffect(() => () => request.current?.abort(), [])

  const choose = (next) => {
    setSite(next)
    setName(savedUsername(next))
    setError(null)
    setMessage(null)
  }

  // Runs one job, showing what it's doing and what went wrong.
  const run = async (what, job) => {
    setBusy(what)
    setError(null)
    setMessage(null)
    request.current?.abort()
    const { signal } = (request.current = new AbortController())
    try {
      await job(signal)
    } catch (problem) {
      if (!signal.aborted) setError(problem.message)
    }
    if (!signal.aborted) setBusy(null)
  }

  const keep = async (found, signal, note) => {
    const good = []
    for (const [i, game] of found.entries()) {
      if (good.length === amount) break
      if (i % 10 === 0) {
        setBusy('Reading')
        await breathe() // so the page doesn't freeze
        if (signal.aborted) return
      }
      const record = makeRecord(game)
      if (record) good.push(record)
    }
    const added = await coaching.add(good)
    onAdded()
    setMessage([added ? `${count(added, 'new game')}` : 'No new games', note].filter(Boolean).join('. '))
  }

  const download = (event) => {
    event.preventDefault()
    const username = name.trim()
    const { label, find } = SITES[site]
    run('Loading', async (signal) => {
      const { games, note } = await find(username, signal, spare(amount))
      if (signal.aborted) return
      if (!games.length) throw new Error(`${label} has no games for "${username}".`)
      saveUsername(site, username)
      await keep(games, signal, note && `${label} only shared one. Download the rest there, and open the file here.`)
    })
  }

  const readFile = (event) => {
    const [chosen] = event.target.files
    event.target.value = '' // so the same file can be picked again
    if (!chosen) return
    run('Reading', async () => {
      const read = readPgnFile(await chosen.text())
      if (!read.games.length) throw new Error('No chess games in that file.')
      const yours = Object.keys(SITES).map((key) => savedUsername(key).toLowerCase()).filter(Boolean)
      setFile({ ...read, name: chosen.name })
      setPlayer((read.players.find(({ name: who }) => yours.includes(who.toLowerCase())) ?? read.players[0]).name)
    })
  }

  const addFile = (event) => {
    event.preventDefault()
    run('Reading', async (signal) => {
      await keep(gamesOf(file, player), signal)
      setFile(null)
    })
  }

  const startOver = () => {
    if (window.confirm('Remove all the games, grades and puzzles from the Coach tab? This can\'t be undone.')) run('Removing', coaching.startOver)
  }

  const { label } = SITES[site]
  return (
    <section className={`add-games ${first ? 'first' : ''}`}>
      {first && <h2>Learn from your own games</h2>}
      <form onSubmit={download}>
        <div className="sites two" role="group" aria-label="Where you play">
          {Object.entries(SITES).map(([key, { label: text }]) => (
            <button type="button" key={key} aria-pressed={site === key} onClick={() => choose(key)}>{text}</button>
          ))}
        </div>
        <input type="text" aria-label={`${label} username`} placeholder="Username" autoCapitalize="none" autoComplete="off" spellCheck={false} value={name} onChange={(event) => setName(event.target.value)} />
        <select aria-label="How many games" value={amount} onChange={(event) => setAmount(Number(event.target.value))}>
          {AMOUNTS.map((value) => <option key={value} value={value}>{value} games</option>)}
        </select>
        <button className="primary" disabled={Boolean(busy) || !name.trim()}>Get games</button>
      </form>

      {file ? (
        <form onSubmit={addFile}>
          <label>
            Who are you?
            <select value={player} onChange={(event) => setPlayer(event.target.value)}>
              {file.players.slice(0, 50).map(({ name: who, count: games }) => <option key={who} value={who}>{who} ({count(games)})</option>)}
            </select>
          </label>
          <button className="primary" disabled={Boolean(busy)}>Add</button>
          <button type="button" onClick={() => setFile(null)}>Cancel</button>
        </form>
      ) : (
        <p className="from-file">
          <label className="button">
            Open PGN file
            <input className="unseen" type="file" accept=".pgn,.txt" disabled={Boolean(busy)} onChange={readFile} />
          </label>
        </p>
      )}

      <div role="status">
        {busy && <p className="line">{busy}…</p>}
        {message && <p>{message}</p>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!first && <button className="quiet" disabled={Boolean(busy)} onClick={startOver}>Remove all</button>}
    </section>
  )
}
