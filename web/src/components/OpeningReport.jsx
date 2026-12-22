import { useMemo, useState } from 'react'
import { bookMoves, useBook } from '../lib/book.js'
import { bookExits, openingStats } from '../lib/coach.js'
import Badge from './Badge.jsx'
import Icon from './Icon.jsx'
import Mistake from './Mistake.jsx'
import { Piece } from './pieces.jsx'

const MOST_SHOWN = 12
const RESULTS = { Won: 'won', Draw: 'draw', Lost: 'lost' }
const countOf = (games, result) => games.filter((record) => record.result === result).length
const resultsText = (games) => Object.keys(RESULTS).map((result) => `${result}: ${countOf(games, result)}`).join(', ')
const sideName = (color) => (color === 'w' ? 'White' : 'Black')
const ratingFor = (loss) => (loss < 0.02 ? 'excellent' : loss < 0.05 ? 'good' : loss < 0.1 ? 'inaccuracy' : loss < 0.2 ? 'mistake' : 'blunder')

// How your openings go, and where you stop following the book.
export default function OpeningReport({ records, mistakes, onReview }) {
  const openings = useMemo(() => openingStats(records), [records])
  const bookReady = useBook()
  const exits = useMemo(
    () => bookExits(records).slice(0, MOST_SHOWN).map((exit) => ({ ...exit, options: bookMoves(exit.fen).map((move) => move.san) })),
    [records, bookReady],
  )
  const traps = mistakes.filter(({ book }) => book)
  const [all, setAll] = useState(false)
  const most = openings[0]?.records.length ?? 1
  const shown = all ? openings : openings.slice(0, MOST_SHOWN)

  return (
    <>
      <section className="bars openings">
        <div className="chart-head">
          <h2><Icon name="lessons" size={24} /> Openings</h2>
          <ul className="key">{Object.entries(RESULTS).map(([result, name]) => <li key={result}><span className={`swatch ${name}`} /> {result}</li>)}</ul>
        </div>
        <ul>
          {shown.map(({ key, family, color, records: games, score }) => (
            <li key={key}>
              <span><Piece type="k" color={color} role="img" aria-label={sideName(color)}><title>{sideName(color)}</title></Piece> {family}</span>
              <span className="bar" role="img" aria-label={resultsText(games)} title={resultsText(games)}>
                {Object.entries(RESULTS).map(([result, name]) => {
                  const count = countOf(games, result)
                  return count > 0 && <span key={result} className={name} style={{ width: `${(count / most) * 100}%` }} />
                })}
              </span>
              <strong>{(score * 100).toFixed(0)}%</strong>
            </li>
          ))}
        </ul>
        {openings.length > MOST_SHOWN && <button onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${openings.length}`}</button>}
      </section>

      {exits.length > 0 && <section>
        <h2>Where you left the book</h2>
        <ul className="exits">
          {exits.map((exit) => (
            <li key={exit.key}>
              <Piece type="k" color={exit.color} role="img" aria-label={sideName(exit.color)}><title>{sideName(exit.color)}</title></Piece>
              <div>
                <span className="line">{exit.name}</span>
                <p>
                  <span title="Your move"><Badge rating={ratingFor(exit.loss)} /> <strong>{exit.san}</strong>{exit.records.length > 1 && ` ×${exit.records.length}`}</span>
                  {exit.options.length > 0 && <span title="Book moves"><Badge rating="book" /> {exit.options.slice(0, 5).join(', ')}</span>}
                </p>
              </div>
              <button onClick={() => onReview({ record: exit.records[0], ply: exit.ply })} aria-label="See the game" title="See the game"><Icon name="review" /></button>
            </li>
          ))}
        </ul>
      </section>}

      {traps.length > 0 && (
        <section>
          <h2>Book moves that went wrong</h2>
          <div className="examples">
            {traps.slice(0, MOST_SHOWN).map((mistake) => (
              <Mistake key={`${mistake.record.id}-${mistake.ply}`} mistake={mistake} onReview={onReview} />
            ))}
          </div>
        </section>
      )}
    </>
  )
}
