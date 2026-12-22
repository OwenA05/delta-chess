import Icon from './Icon.jsx'
import { Piece } from './pieces.jsx'

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' }

// A player's name, the pieces they've taken, and the time they have left if there's a clock.
// `side` comes from material.js.
export default function Player({ name, note, time, color, side, turn, picture, className = '' }) {
  const other = color === 'w' ? 'b' : 'w'
  const { taken, lead } = side
  return (
    <section className={`player ${turn ? 'turn' : ''} ${className}`}>
      <div className="picture">{picture ?? <Piece type="p" color={color} width="36" height="36" />}</div>
      <div className="who">
        <strong>{name}</strong>
        {note && <span className="muted">{note}</span>}
      </div>
      <div
        className="taken"
        role="img"
        aria-label={
          (taken.length ? `Has taken: ${taken.map((type) => NAMES[type]).join(', ')}.` : 'Has taken nothing yet.') +
          (lead ? ` Ahead by ${lead}.` : '')
        }
      >
        {taken.map((type, i) => (
          <Piece key={i} type={type} color={other} className={taken[i - 1] === type ? 'same' : ''} />
        ))}
        {lead > 0 && <span className="lead">+{lead}</span>}
      </div>
      {time && <div className="time" role="img" aria-label={`Time left: ${time}`}><Icon name="clock" size={18} />{time}</div>}
    </section>
  )
}
