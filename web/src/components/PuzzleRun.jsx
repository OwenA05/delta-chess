import { dotsOf, isBig, SET } from '../lib/run.js'
import Icon from './Icon.jsx'
import Mark from './Mark.jsx'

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
          <Mark key={i} result={dots[i]} />
        ))}
      </div>
    </div>
  )
}
