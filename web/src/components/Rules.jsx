import { percent } from '../lib/proof.js'
import { ORIGINAL_WEIGHTS, WEIGHT_INFO } from '../lib/weights.js'
import Icon from './Icon.jsx'
import { Piece } from './pieces.jsx'

const PIECES = { knight: 'n', bishop: 'b', rook: 'r', queen: 'q' }

// What the champion cares about, next to the original numbers. `merged` are the numbers
// that are playing for the title in a finale.
export default function Rules({ champion, merged }) {
  const now = champion.weights
  const text = (name) => `${WEIGHT_INFO[name].label}: ${now[name]}, was ${ORIGINAL_WEIGHTS[name]}${merged ? `, merged ${merged[name]}` : ''}`
  const all = (name) => [now[name], ORIGINAL_WEIGHTS[name], merged?.[name] ?? 0]
  // A rule that has always been 0 does nothing.
  const rules = Object.keys(WEIGHT_INFO).filter((name) => !PIECES[name] && Math.max(...all(name)) > 0)
  const most = Math.max(...rules.flatMap(all))
  const place = (value) => ({ left: `${(value / most) * 100}%` })

  return (
    <section className="bars rules">
      <div className="chart-head">
        <h2><Icon name="evolve" size={24} /> Delta's rules</h2>
        <ul className="key">
          <li><span className="swatch lit" /> Now</li>
          <li><span className="swatch before" /> Original</li>
          {merged && <li><span className="merged" /> Merged</li>}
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
              <span className="before" style={{ width: `${(ORIGINAL_WEIGHTS[name] / most) * 100}%` }} />
              {now[name] > 0 && <span className="lit" style={{ width: `${(now[name] / most) * 100}%` }} />}
              <i className="was" style={place(ORIGINAL_WEIGHTS[name])} />
              {merged && <i className="merged" style={place(merged[name])} />}
            </span>
            <strong>{now[name]}</strong>
          </li>
        ))}
      </ul>
      {champion.generation > 0 && <p className="line">Generation {champion.generation} · won {percent(champion.titleMatch)}</p>}
    </section>
  )
}
