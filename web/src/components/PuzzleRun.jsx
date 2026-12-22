import { dotsOf, isBig, SET } from '../lib/run.js'
import Icon from './Icon.jsx'

const MARKS = { solved: 'M5 12.5l4.5 4.5L19 7.5', hinted: 'M12 5v9M12 18.5v.5', missed: 'M6.5 6.5l11 11M17.5 6.5l-11 11' }

// A dot for each of your last puzzles, and how many you've solved in a row. `finished` is true
// between solving a puzzle and going to the next one. `children` goes beside the streak.
export default function PuzzleRun({ run, finished, children }) {
  const { results, streak, best } = run
  const dots = dotsOf(results, finished)
  const count = (result) => dots.filter((dot) => dot === result).length
  const big = finished && isBig(run)
  return (
    <div className="verdict run">
      <div className="run-top">
        {children}
        <span className={`streak ${streak ? 'lit' : ''} ${big ? 'big' : ''}`} title="Solved in a row" aria-live="polite">
          <Icon name="flame" size={32} />
          <strong>{streak}</strong>
          <span className={big ? '' : 'unseen'}>in a row{big && '!'}</span>
        </span>
        {best > streak && <span className="muted">Best {best}</span>}
      </div>
      <div className="dots" role="img" aria-label={`${dots.length} of ${SET} done: ${count('solved')} solved, ${count('hinted')} with a hint, ${count('missed')} missed`}>
        {Array.from({ length: SET }, (_, i) => (
          <span key={i} className={`run-dot ${dots[i] ?? ''}`}>
            {dots[i] && <svg viewBox="0 0 24 24"><path d={MARKS[dots[i]]} /></svg>}
          </span>
        ))}
      </div>
    </div>
  )
}
