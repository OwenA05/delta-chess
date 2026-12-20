import { useState } from 'react'
import { fetchLichessGame, readLichessLink } from '../lib/online.js'
import OnlineGames from './OnlineGames.jsx'

export default function LoadGame({ onLoad, open }) {
  const [text, setText] = useState('')
  const [error, setError] = useState(null)

  const [busy, setBusy] = useState(false)

  const load = (pgn, color) => {
    try {
      onLoad(pgn, color)
      setText('')
      setError(null)
    } catch {
      setError("That doesn't look like a chess game. Paste a whole PGN or a Lichess game link.")
    }
  }

  const loadText = async () => {
    const link = readLichessLink(text)
    if (!link) return load(text)
    setBusy(true)
    setError(null)
    try {
      load(await fetchLichessGame(link.id), link.color)
    } catch (problem) {
      setError(problem.message)
    }
    setBusy(false)
  }

  return (
    <details className="load-game" open={open}>
      <summary>Review another game</summary>
      <OnlineGames onPick={onLoad} />
      <textarea
        aria-label="PGN or Lichess game link"
        placeholder="Or paste a PGN or a Lichess game link"
        rows={3}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="load-actions">
        <button className="primary" disabled={busy || !text.trim()} onClick={loadText}>{busy ? 'Loading…' : 'Review game'}</button>
        <label className="file">
          or open a file
          <input
            type="file"
            accept=".pgn,.txt"
            onChange={async (event) => {
              const file = event.target.files[0]
              event.target.value = ''
              if (file) load(await file.text())
            }}
          />
        </label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </details>
  )
}
