import { useState } from 'react'

export default function LoadGame({ onLoad, open }) {
  const [text, setText] = useState('')
  const [error, setError] = useState(null)

  const load = (pgn) => {
    try {
      onLoad(pgn)
      setText('')
      setError(null)
    } catch {
      setError("That doesn't look like a chess game. Copy the whole PGN and try again.")
    }
  }

  return (
    <details className="load-game" open={open}>
      <summary>Review another game</summary>
      <textarea
        aria-label="PGN text"
        placeholder="Paste a PGN here"
        rows={5}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="load-actions">
        <button className="primary" disabled={!text.trim()} onClick={() => load(text)}>Review game</button>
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
