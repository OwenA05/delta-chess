const SHAPES = { solved: 'M5 12.5l4.5 4.5L19 7.5', hinted: 'M12 5v9M12 18.5v.5', missed: 'M6.5 6.5l11 11M17.5 6.5l-11 11', draw: 'M6.5 9.5h11M6.5 14.5h11' }

// A small round mark for how something went. Without a `result` it's an empty circle.
export default function Mark({ result, label }) {
  return (
    <span className={`mark ${result ?? ''}`} {...(label && { role: 'img', 'aria-label': label, title: label })}>
      {result && <svg viewBox="0 0 24 24" aria-hidden="true"><path d={SHAPES[result]} /></svg>}
    </span>
  )
}
