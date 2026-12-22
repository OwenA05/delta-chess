import { percent } from '../lib/proof.js'
import { ORIGINAL_WEIGHTS, WEIGHT_INFO } from '../lib/weights.js'
import Icon from './Icon.jsx'
import { Piece } from './pieces.jsx'

const PIECES = { knight: 'n', bishop: 'b', rook: 'r', queen: 'q' }

// What the champion cares about, next to the original numbers.
export default function Rules({ champion }) {
  const now = champion.weights
  const text = (name) => `${WEIGHT_INFO[name].label}: ${now[name]}, was ${ORIGINAL_WEIGHTS[name]}`
  const all = (name) => [now[name], ORIGINAL_WEIGHTS[name]]
  // A rule that has always been 0 does nothing.
  const rules = Object.keys(WEIGHT_INFO).filter((name) => !PIECES[name] && Math.max(...all(name)) > 0)
  const most = Math.max(...rules.flatMap(all))
  const share = (value) => `${(value / most) * 100}%`

  return (
    <section className="bars rules">
      <div className="chart-head">
        <h2><Icon name="evolve" size={24} /> Delta's rules</h2>
        <ul className="key">
          <li><span className="swatch lit" /> Now</li>
          <li><span className="swatch before" /> Original</li>
        </ul>
      </div>
      <ul className="worth">
        {Object.entries(PIECES).map(([name, type]) => (
          <li key={name} title={text(name)}>
            <Piece type={type} color="w" role="img" aria-label={WEIGHT_INFO[name].label} />
            <strong>{now[name]}</strong>
            <small>was {ORIGINAL_WEIGHTS[name]}</small>
          </li>
        ))}
      </ul>
      <ul>
        {rules.map((name) => (
          <li key={name}>
            <span>{WEIGHT_INFO[name].label}</span>
            <span className="bar" role="img" aria-label={text(name)} title={text(name)}>
              {/* The original goes behind, so a rule that shrank shows how much it lost. */}
              <span className="before" style={{ width: share(ORIGINAL_WEIGHTS[name]) }} />
              {now[name] > 0 && <span className="lit" style={{ width: share(now[name]) }} />}
              <i className="was" style={{ left: share(ORIGINAL_WEIGHTS[name]) }} />
            </span>
            <strong>{now[name]}</strong>
          </li>
        ))}
      </ul>
      {champion.generation > 0 && <p className="line">Generation {champion.generation} · won {percent(champion.titleMatch)}</p>}
    </section>
  )
}
