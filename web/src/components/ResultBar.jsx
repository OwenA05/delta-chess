const RESULTS = { won: 'Won', draw: 'Draw', lost: 'Lost' }

// Games won, drawn and lost as one bar. `counts` is { won, draw, lost }, and `most` is how
// many games fill the whole bar.
export default function ResultBar({ counts, most = counts.won + counts.draw + counts.lost, note }) {
  const text = Object.entries(RESULTS).map(([name, result]) => `${result}: ${counts[name]}`).join(', ') + (note ? `, ${note}` : '')
  return (
    <span className="bar" role="img" aria-label={text} title={text}>
      {Object.keys(RESULTS).map((name) => counts[name] > 0 && <span key={name} className={name} style={{ width: `${(counts[name] / most) * 100}%` }} />)}
    </span>
  )
}

export const ResultKey = () => (
  <ul className="key">{Object.entries(RESULTS).map(([name, result]) => <li key={name}><span className={`swatch ${name}`} /> {result}</li>)}</ul>
)
