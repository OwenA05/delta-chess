import { OPPONENTS } from '../../scripts/opponents/index.js'
import { levelName } from '../lib/levels.js'
import { deltaOutcome } from '../lib/record.js'

const MOST_SHOWN = 30

export default function Archive({ title, empty, games, archive, onReview }) {
  const { gradingId, loadError, gradeError, unsaved, retrySave } = archive

  const outcome = (record) => {
    const opponent = record.stockfishElo ? `Stockfish (${levelName(record.stockfishElo)})` : 'You'
    return { win: 'Delta won', draw: 'Draw', loss: `${opponent} won` }[deltaOutcome(record)]
  }
  const grade = (record) => {
    if (!record.grades) return record.id === gradingId ? 'Stockfish is grading…' : 'Waiting to be graded'
    const { player, delta } = record.grades.accuracy
    const show = (value) => value?.toFixed(0) ?? '–'
    return `Accuracy: ${record.stockfishElo ? 'Stockfish' : 'you'} ${show(player)}, Delta ${show(delta)}`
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
        {games.slice(0, MOST_SHOWN).map((record) => (
          <li key={record.id}>
            <div>
              <strong>{outcome(record)}</strong>{' '}
              <span className="muted">
                {new Date(record.playedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
              </span>
              {OPPONENTS[record.deltaVersion] && !record.stockfishElo && (
                <p className="line">You played: {OPPONENTS[record.deltaVersion].label}</p>
              )}
              {record.level && <p className="line">You played: Delta at level {record.level}</p>}
              {record.opening && <p className="line">Started from: {record.opening.name}</p>}
              <p className="line">{grade(record)}</p>
            </div>
            <button onClick={() => onReview(record.pgn)} aria-label={`Review game from ${record.playedAt}`}>Review</button>
          </li>
        ))}
      </ul>
      {games.length > MOST_SHOWN && (
        <p className="line">Showing the newest {MOST_SHOWN} of {games.length}. The rest are in the games folder.</p>
      )}
    </section>
  )
}
