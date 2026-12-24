// The chess pieces, in the style picked in Settings.
import { useLook } from '../lib/look.js'
import { publicFile } from '../lib/site.js'

// A `piece-detail` is a line drawn on a piece, and a `piece-line` sticks out of it.
const CLASSIC = {
  p: <path d="M22.5 7.5a4.6 4.6 0 0 1 3.3 7.8 6.9 6.9 0 0 1 1.2 9.9c4.4 2.2 7.3 6.8 7.3 13.3H10.7c0-6.5 2.9-11.1 7.3-13.3a6.9 6.9 0 0 1 1.2-9.9 4.6 4.6 0 0 1 3.3-7.8z" />,
  n: (
    <>
      <path d="M15 38.5c0-9.5 9-10.5 8.4-18.6-1.6 2.9-4 4.2-6.4 5.2-1.9.8-2.4 3-4.2 3.6-.9.3-1.3-.7-.9-1.7-1 .9-2.2 1-3.2.3-1.7-1.1-1.7-3.2-.8-4.9 1.5-2.9 3.3-5 4.2-8.3.5-1.7 1.3-3 2.5-4l-.5-4.4 4 2.5L21 5.5l1.7 3.5c9.3.8 14 8.7 14 19 0 4-.2 7.5-.5 10.5z" />
      <path d="M25.5 11.8c6 1.9 8.5 8 8.5 16.2 0 3.5-.1 5.7-.3 8" className="piece-detail" />
      <ellipse cx="16.2" cy="14.8" rx="1.1" ry="1.7" transform="rotate(25 16.2 14.8)" className="piece-eye" />
      <circle cx="10.6" cy="23.8" r=".9" className="piece-eye" />
    </>
  ),
  b: (
    <>
      <path d="M22.5 34.8c2.6 1.9 6 1.3 9.5 1.3 2.5 0 4.6.6 5.6 2.1-1.1 1.6-3.6 1.4-6.1 1-3.5-.5-7 .4-9-1.1-2 1.5-5.5.6-9 1.1-2.5.4-5 .6-6.1-1 1-1.5 3.1-2.1 5.6-2.1 3.5 0 6.9.6 9.5-1.3z" />
      <circle cx="22.5" cy="7.6" r="2.7" />
      <path d="M22.5 10.3c5.6 3 8.9 7.3 8.9 12.1 0 2.9-1.3 5-3.2 6.4l1.3 3.5c-1.6 1.9-4 2.8-7 2.8s-5.4-.9-7-2.8l1.3-3.5c-1.9-1.4-3.2-3.5-3.2-6.4 0-4.8 3.3-9.1 8.9-12.1z" />
      <path d="M22.5 16.5v7.5M18.8 20.2h7.4M16.8 28.8c3.5-1 7.9-1 11.4 0M15.7 32.2c4-1.1 9.6-1.1 13.6 0" className="piece-detail" />
    </>
  ),
  r: (
    <>
      <path d="M11 8.5h4.8v2.8h4.3V8.5h4.8v2.8h4.3V8.5H34V14l-3.2 3.2v13l2.2 3.3h2.5v5h-26v-5H12l2.2-3.3v-13L11 14z" />
      <path d="M12 14h21M14.5 17.3h16M14.5 30h16M12.5 33.5h20" className="piece-detail" />
    </>
  ),
  q: (
    <>
      <path d="M7.6 14.5l4.7 12.4 2.6 8.6h15.2l2.6-8.6 4.7-12.4-6.7 8.6-.5-11.8-4.8 11.2-2.9-12.7-2.9 12.7-4.8-11.2-.5 11.8z" />
      <path d="M12.3 26.8c6-1.8 14.4-1.8 20.4 0-.2 2.5-2.2 3.3-2.1 5.3.2 1.7 1.5 2.5 1.5 4.7-5.5 2.2-13.7 2.2-19.2 0 0-2.2 1.3-3 1.5-4.7.1-2-1.9-2.8-2.1-5.3z" />
      <circle cx="7.3" cy="13" r="2.3" />
      <circle cx="14.7" cy="9.8" r="2.3" />
      <circle cx="22.5" cy="8.4" r="2.3" />
      <circle cx="30.3" cy="9.8" r="2.3" />
      <circle cx="37.7" cy="13" r="2.3" />
      <path d="M13.2 27.6c5.7-1.5 12.9-1.5 18.6 0M14.8 31.8c4.9-1.2 10.5-1.2 15.4 0M13.6 35.3c5.4-1.3 12.4-1.3 17.8 0" className="piece-detail" />
    </>
  ),
  k: (
    <>
      <path d="M22.5 4v8M18.9 7h7.2" className="piece-line" />
      <path d="M12.5 30c-5-3-7.6-6.2-7.1-10.3.6-4.5 5-6.4 9.1-5.3 4.6 1.2 7.5 5 8 12.1.5-7.1 3.4-10.9 8-12.1 4.1-1.1 8.5.8 9.1 5.3.5 4.1-2.1 7.3-7.1 10.3v7c-5.5 2.3-14.5 2.3-20 0z" />
      <path d="M22.5 26c-3-5-4.7-8-4.7-10.5a4.7 4.7 0 0 1 9.4 0c0 2.5-1.7 5.5-4.7 10.5z" />
      <path d="M22.5 26v3" className="piece-detail" />
      <path d="M13.5 27.3C9.5 25 7.5 22.7 7.9 19.9c.4-2.8 3.2-4 6-3.2 3.7 1 5.9 4.1 6.4 9.1M31.5 27.3c4-2.3 6-4.6 5.6-7.4-.4-2.8-3.2-4-6-3.2-3.7 1-5.9 4.1-6.4 9.1" className="piece-inlay" />
      <path d="M13 30c5.8-1.8 13.2-1.8 19 0M13 33.5c5.8-1.8 13.2-1.8 19 0" className="piece-detail" />
    </>
  ),
}

const BASE = <rect x="11" y="32" width="23" height="6.5" rx="2" />
const MODERN = {
  p: (
    <>
      <path d="M18.8 19h7.4l3.3 13h-14z" />
      <circle cx="22.5" cy="14.5" r="6" />
      {BASE}
    </>
  ),
  n: (
    <>
      <path d="M14.5 32c0-6 5.2-8 6-12.2l-6.3 3.7-4.2-4.7 6.6-8.6V6.3l4.8 3.6C29 10.4 33 17 33 25c0 2.5-.3 5-.8 7z" />
      <circle cx="18.7" cy="14.6" r="1.3" className="piece-eye" />
      {BASE}
    </>
  ),
  b: (
    <>
      <path d="M18.8 25h7.4l3 7H15.8z" />
      <path d="M22.5 6.5c5 4.3 7.7 8.3 7.7 12.7a7.7 7.7 0 0 1-15.4 0c0-4.4 2.7-8.4 7.7-12.7z" />
      <path d="M27 13.5l-4.8 6.5" className="piece-detail" />
      {BASE}
    </>
  ),
  r: (
    <>
      <path d="M12.5 8h5v3.5H20V8h5v3.5h2.5V8h5v8.5l-3 2.5L31 32H14l1.5-13-3-2.5z" />
      {BASE}
    </>
  ),
  q: (
    <>
      <path d="M8.5 13l7 7.5 7-11.5 7 11.5 7-7.5-4.5 19H13z" />
      <circle cx="8.5" cy="12" r="2.4" />
      <circle cx="22.5" cy="8" r="2.4" />
      <circle cx="36.5" cy="12" r="2.4" />
      {BASE}
    </>
  ),
  k: (
    <>
      <path d="M20.8 3.5h3.4v3h3.3v3.3h-3.3V15h-3.4V9.8h-3.3V6.5h3.3z" />
      <path d="M14 14.5h17a3 3 0 0 1 2.9 3.7L31 32H14l-2.9-13.8a3 3 0 0 1 2.9-3.7z" />
      {BASE}
    </>
  ),
}

// `type` is a letter like "q", and `color` is "w" or "b". `look` is for showing pieces other
// than the ones picked in Settings.
export function Piece({ type, color, look, className = '', children, ...rest }) {
  const picked = useLook('pieces')
  const style = look ?? picked
  const shapes = { classic: CLASSIC, modern: MODERN }[style]
  return (
    <svg viewBox="0 0 45 45" className={`piece ${color === 'w' ? 'white' : 'black'} ${shapes ? style : 'art'} ${className}`} {...rest}>
      {children}
      {shapes ? shapes[type] : <image href={publicFile(`looks/${style}/${color}${type.toUpperCase()}.svg`)} width="45" height="45" />}
    </svg>
  )
}

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

// In the form the board wants: { wP: () => ..., bK: () => ... }. The name, like
// "White knight, f3", is what a screen reader says for the piece.
export const PIECES = Object.fromEntries(
  ['w', 'b'].flatMap((color) =>
    Object.keys(NAMES).map((type) => [
      color + type.toUpperCase(),
      ({ svgStyle, square } = {}) => {
        const name = `${color === 'w' ? 'White' : 'Black'} ${NAMES[type]}${square ? `, ${square}` : ''}`
        return <Piece type={type} color={color} style={svgStyle} width="100%" height="100%" role="img" aria-label={name} />
      },
    ]),
  ),
)
