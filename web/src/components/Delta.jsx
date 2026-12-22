import { useEffect, useState } from 'react'
import Archive from './Archive.jsx'
import Notebook from './Notebook.jsx'
import Rules from './Rules.jsx'

const Total = ({ value, one, many }) => (
  <div><strong>{value?.toLocaleString() ?? '–'}</strong> {value === 1 ? one : many}</div>
)

// What Delta has learned. It's trained from the terminal: see the README.
// `champion` is null until it has loaded.
export default function Delta({ active, archive, champion, onReview }) {
  const [lessons, setLessons] = useState(null) // how many its eyes were trained on
  useEffect(() => {
    fetch('/api/eyes')
      .then((response) => (response.ok ? response.json() : null))
      .then((eyes) => setLessons(eyes?.lessons ?? null))
      .catch(() => {}) // the page shows a dash
  }, [])
  const games = archive.games.filter((record) => record.stockfishElo)

  return (
    <main className="coach delta" hidden={!active}>
      <div className="insights">
        <div className="phases">
          <Total value={archive.positions} one="position" many="positions" />
          <Total value={games.length} one="training game" many="training games" />
          <Total value={lessons} one="lesson" many="lessons" />
          <Total value={champion?.generation} one="generation" many="generations" />
        </div>
        <Notebook games={games} />
        {champion && <Rules champion={champion} />}
        <Archive title="Training games" empty="No games yet" games={games} archive={archive} onReview={onReview} />
      </div>
    </main>
  )
}
