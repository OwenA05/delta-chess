import Archive from './Archive.jsx'
import Notebook from './Notebook.jsx'
import Rules from './Rules.jsx'
import { LESSONS } from '../lib/version.js'

// Billions are too long to write out.
const inWords = new Intl.NumberFormat('en', { notation: 'compact', compactDisplay: 'long' })

const Total = ({ value, one, many }) => (
  <div><strong>{value?.toLocaleString() ?? '–'}</strong> {value === 1 ? one : many}</div>
)

// What Delta has learned. It's trained from the terminal: see the README.
// `champion` is null until it has loaded.
export default function Delta({ active, archive, champion, onReview }) {
  const games = archive.games.filter((record) => record.stockfishElo)

  return (
    <main className="coach delta" hidden={!active}>
      <div className="insights">
        <div className="phases">
          <Total value={archive.positions} one="position" many="positions" />
          <Total value={games.length} one="training game" many="training games" />
          <div><strong>{inWords.format(LESSONS)}</strong> lessons</div>
          <Total value={champion?.generation} one="generation" many="generations" />
        </div>
        <Notebook games={games} />
        {champion && <Rules champion={champion} />}
        <Archive title="Training games" empty="No games yet" games={games} archive={archive} onReview={onReview} />
      </div>
    </main>
  )
}
