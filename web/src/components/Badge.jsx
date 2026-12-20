import { RATINGS } from '../lib/rating.js'

const Exclamation = () => (
  <>
    <path d="M12 6.2v7.2" />
    <circle className="dot" cx="12" cy="17.6" r="1.7" />
  </>
)
const Question = () => (
  <>
    <path d="M8.8 9.2a3.2 3.2 0 1 1 5 2.7c-1.1.7-1.8 1.2-1.8 2.3" />
    <circle className="dot" cx="12" cy="17.8" r="1.6" />
  </>
)
const Left = ({ children }) => <g transform="translate(-3.4 1.2) scale(.9)">{children}</g>
const Right = ({ children }) => <g transform="translate(5.6 1.2) scale(.9)">{children}</g>

// One drawing for each rating, on a 24 by 24 grid.
const SHAPES = {
  brilliant: <><Left><Exclamation /></Left><Right><Exclamation /></Right></>,
  great: <Exclamation />,
  best: <path className="dot" d="M12 4.6l2.2 4.8 5.2.6-3.9 3.5 1.1 5.1-4.6-2.6-4.6 2.6 1.1-5.1L4.6 10l5.2-.6z" />,
  excellent: (
    <g className="dot">
      <rect x="4.4" y="10.8" width="3.4" height="8" rx="1" />
      <path d="M9.2 11.2l3-6.4c1.7 0 2.7 1.2 2.4 2.8l-.5 2.6h3.9c1.3 0 2.1 1.1 1.8 2.3l-1.2 4.7c-.2 1-1 1.6-2 1.6H9.2z" />
    </g>
  ),
  good: <path d="M7 12.5l3.6 3.6L17.2 8.6" />,
  book: <path d="M12 7.4C10 6 7.6 5.7 4.8 5.7v11.6c2.8 0 5.2.3 7.2 1.7 2-1.4 4.4-1.7 7.2-1.7V5.7c-2.8 0-5.2.3-7.2 1.7zM12 7.4V19" />,
  inaccuracy: <><Left><Question /></Left><Right><Exclamation /></Right></>,
  mistake: <Question />,
  blunder: <><Left><Question /></Left><Right><Question /></Right></>,
}

export default function Badge({ rating, className = '' }) {
  const { ring, label } = RATINGS[rating]
  return (
    <span className={`badge ${className}`} style={{ color: ring }} title={label} role="img" aria-label={label}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle className="ring" cx="12" cy="12" r="10.9" />
        <g transform="translate(12 12) scale(.78) translate(-12 -12)">{SHAPES[rating]}</g>
      </svg>
    </span>
  )
}
