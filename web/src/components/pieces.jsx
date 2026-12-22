// The chess pieces. Their colors come from the theme. See themes.css.
const SHAPES = {
  p: (
    <>
      <path d="M18 19.5h9l-1 2.5c.5 5.5 4 8 5 12.5H14c1-4.5 4.5-7 5-12.5z" />
      <circle cx="22.5" cy="14" r="5.8" />
      <rect x="10.5" y="34.5" width="24" height="4.5" rx="1.5" />
    </>
  ),
  n: (
    <>
      <path d="M13.5 34.5c0-8.5 7.5-10 7-15.5-3 .5-4.5 3.8-7.8 3.8-2.2 0-3.7-2.3-2.7-4.3 1.7-3 5-4.5 6-8.5l.7-4.5 4 3.3c8.5.2 13 7 13 15.7 0 4.5-1 7-1 10z" />
      <circle cx="18.3" cy="14.3" r="1.3" className="piece-eye" />
      <rect x="10.5" y="34.5" width="24" height="4.5" rx="1.5" />
    </>
  ),
  b: (
    <>
      <path d="M22.5 10c6.5 4.5 8.5 9.5 7.5 14-.6 2.5-2.6 4-3 5.5l2 5h-13l2-5c-.4-1.5-2.4-3-3-5.5-1-4.5 1-9.5 7.5-14z" />
      <circle cx="22.5" cy="7.8" r="2.7" />
      <path d="M22.5 15.5v8M18.8 19.3h7.4" className="piece-detail" />
      <rect x="10.5" y="34.5" width="24" height="4.5" rx="1.5" />
    </>
  ),
  r: (
    <>
      <path d="M11.5 9h5v3.5h3.5V9h5v3.5h3.5V9h5v8l-3.5 3v9.5l2.5 5h-20l2.5-5V20l-3.5-3z" />
      <path d="M15 20h15" className="piece-detail" />
      <rect x="10.5" y="34.5" width="24" height="4.5" rx="1.5" />
    </>
  ),
  q: (
    <>
      <path d="M8.5 14.5l5.2 9L16 11.5l4.5 11.2 2-13.2 2 13.2L29 11.5l2.3 12 5.2-9-3.3 15 1.3 5h-24l1.3-5z" />
      <circle cx="8.5" cy="13" r="2.2" />
      <circle cx="16" cy="10" r="2.2" />
      <circle cx="22.5" cy="8" r="2.2" />
      <circle cx="29" cy="10" r="2.2" />
      <circle cx="36.5" cy="13" r="2.2" />
      <path d="M12.5 29.5h20" className="piece-detail" />
      <rect x="10.5" y="34.5" width="24" height="4.5" rx="1.5" />
    </>
  ),
  k: (
    <>
      <path d="M22.5 18.5c3.5-6.5 13-4 12 2.5-.7 4.5-4.5 6-5.5 9l1 4.5H15l1-4.5c-1-3-4.8-4.5-5.5-9-1-6.5 8.5-9 12-2.5z" />
      <path d="M22.5 5v12M18.5 9h8" className="piece-cross-edge" />
      <path d="M22.5 5v12M18.5 9h8" className="piece-cross" />
      <path d="M15.5 30h14" className="piece-detail" />
      <rect x="10.5" y="34.5" width="24" height="4.5" rx="1.5" />
    </>
  ),
}

// `type` is a letter like "q", and `color` is "w" or "b".
export function Piece({ type, color, className = '', children, ...rest }) {
  return (
    <svg viewBox="0 0 45 45" className={`piece ${color === 'w' ? 'white' : 'black'} ${className}`} {...rest}>
      {children}
      {SHAPES[type]}
    </svg>
  )
}

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

// In the form the board wants: { wP: () => ..., bK: () => ... }. The name, like
// "White knight, f3", is what a screen reader says for the piece.
export const PIECES = Object.fromEntries(
  ['w', 'b'].flatMap((color) =>
    Object.keys(SHAPES).map((type) => [
      color + type.toUpperCase(),
      ({ svgStyle, square } = {}) => {
        const name = `${color === 'w' ? 'White' : 'Black'} ${NAMES[type]}${square ? `, ${square}` : ''}`
        return <Piece type={type} color={color} style={svgStyle} width="100%" height="100%" role="img" aria-label={name} />
      },
    ]),
  ),
)
