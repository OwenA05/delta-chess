import { TACTICS } from '../lib/tactics.js'
import Icon from './Icon.jsx'

// How often you make each kind of mistake. `phase` lights up one part of the game.
export default function MistakeBars({ mistakes, phase, picked, onPick }) {
  const inPhase = (mistake) => !phase || mistake.phase === phase
  const kinds = Object.keys(TACTICS)
    .map((kind) => {
      const all = mistakes.filter((mistake) => mistake.kind === kind)
      return { kind, all: all.length, count: all.filter(inPhase).length }
    })
    .filter(({ all }) => all)
    .sort((a, b) => (a.kind === 'quiet') - (b.kind === 'quiet') || b.all - a.all)
  const most = Math.max(...kinds.map(({ all }) => all))

  return (
    <section className="bars">
      <div className="chart-head">
        <h2><Icon name="strength" size={24} /> Mistakes</h2>
        <strong>{mistakes.filter(inPhase).length}</strong>
      </div>
      <ul>
        {kinds.map(({ kind, all, count }) => (
          <li key={kind}>
            <button
              aria-pressed={picked === kind}
              disabled={!count}
              onClick={() => onPick(picked === kind ? null : kind)}
            >
              <span>{TACTICS[kind].name}</span>
              <span className="bar">
                <span style={{ width: `${(all / most) * 100}%` }} />
                {count > 0 && <span className="lit" style={{ width: `${(count / most) * 100}%` }} />}
              </span>
              <strong>{count}</strong>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
