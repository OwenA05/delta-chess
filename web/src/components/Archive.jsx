import { OPPONENTS } from '../../scripts/opponents/index.js'
import { levelName } from '../lib/levels.js'
import { deltaOutcome } from '../lib/record.js'
import Outcome from './Outcome.jsx'

const MOST_SHOWN = 30
const FEWEST_MOVES = 3 // a score for fewer moves than this says nothing

export default function Archive({ title, empty, games, archive, onReview }) {
  const { gradingId, loadError, gradeError, unsaved, retrySave } = archive

  // For a game against you, how it went for you. In a training game, how it went for Delta.
  const outcome = (record) => {
    const delta = { win: 'won', draw: 'draw', loss: 'lost' }[deltaOutcome(record)]
    if (record.stockfishElo) return { result: delta, color: record.deltaColor }
    return { result: { won: 'lost', draw: 'draw', lost: 'won' }[delta], color: record.deltaColor === 'w' ? 'b' : 'w' }
  }
  const name = (record) => {
    if (record.stockfishElo) return `Stockfish ${levelName(record.stockfishElo)}`
    return { win: 'Delta won', draw: 'Draw', loss: 'You won' }[deltaOutcome(record)]
  }
  const grade = (record) => {
    if (!record.grades) return record.id === gradingId ? 'Grading…' : 'Not graded yet'
    const { accuracy: { player, delta }, deltaMoves } = record.grades
    if (deltaMoves < FEWEST_MOVES || player === null || delta === null) return null
    return `${record.stockfishElo ? 'Stockfish' : 'You'} ${player.toFixed(0)}% · Delta ${delta.toFixed(0)}%`
  }

  return (
    <section className="archive">
      <h2>{title}</h2>
      {loadError && <p className="error" role="alert">Couldn't open the saved games. {loadError}</p>}
      {gradeError && <p className="error" role="alert">Grading stopped. {gradeError} Reload the page to try again.</p>}
      {unsaved.length > 0 && (
        <p className="error" role="alert">
          {unsaved.length === 1 ? 'A game' : `${unsaved.length} games`} couldn't be saved. Check the site is still running.{' '}
          <button onClick={retrySave}>Try again</button>
        </p>
      )}
      {!games.length && !loadError && <p className="line">{empty}</p>}
      <ul>
        {games.slice(0, MOST_SHOWN).map((record) => {
          const score = grade(record)
          return (
            <li key={record.id}>
              <Outcome {...outcome(record)} />
              <div>
                <strong>{name(record)}</strong>{' '}
                <span className="muted">
                  {new Date(record.playedAt).toLocaleDateString([], { dateStyle: 'medium' })}
                </span>
                {OPPONENTS[record.deltaVersion] && !record.stockfishElo && (
                  <p className="line">{OPPONENTS[record.deltaVersion].label}</p>
                )}
                {record.level && <p className="line">Level {record.level}</p>}
                {record.opening && <p className="line">{record.opening.name}</p>}
                {score && <p className="line">{score}</p>}
              </div>
              <button onClick={() => onReview(record.pgn)} aria-label={`Review game from ${record.playedAt}`}>Review</button>
            </li>
          )
        })}
      </ul>
      {games.length > MOST_SHOWN && (
        <p className="line">{MOST_SHOWN} of {games.length}</p>
      )}
    </section>
  )
}
