const SHAPES = { solved: 'M5 12.5l4.5 4.5L19 7.5', hinted: 'M12 5v9M12 18.5v.5', missed: 'M6.5 6.5l11 11M17.5 6.5l-11 11' }

// A small round mark for how a puzzle went. Without a `result` it's an empty circle.
export default function Mark({ result }) {
  return <span className={`mark ${result ?? ''}`}>{result && <svg viewBox="0 0 24 24"><path d={SHAPES[result]} /></svg>}</span>
}
