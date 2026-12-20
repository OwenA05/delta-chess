import { accuracy, RATINGS } from '../lib/rating.js'
import Badge from './Badge.jsx'
import { Piece } from './pieces.jsx'

export default function Summary({ game, reviews }) {
  const bySide = (color) => reviews.filter((review, i) => review && game.moves[i].color === color)
  const sides = [
    { color: 'w', name: game.white.name, list: bySide('w') },
    { color: 'b', name: game.black.name, list: bySide('b') },
  ]
  const count = (list, rating) => list.filter((review) => review.rating === rating).length
  const score = (list) => accuracy(list.map((review) => review.loss))?.toFixed(1) ?? '–'

  return (
    <table className="summary">
      {/* Names can be long, so each gets a full line here and only a king beside its counts. */}
      <caption>
        <span className="side-name">Accuracy</span>
        {sides.map(({ color, name, list }) => (
          <span className="side-name" key={color}>
            <Piece type="k" color={color} aria-hidden="true" />
            <span className={name.length > 18 ? 'long' : undefined}>{name}</span>
            <span className="percent">{score(list)}<small>%</small></span>
          </span>
        ))}
      </caption>
      <thead>
        <tr>
          <td />
          {Object.keys(RATINGS).map((rating) => <th scope="col" key={rating}><Badge rating={rating} /></th>)}
        </tr>
      </thead>
      <tbody>
        {sides.map(({ color, name, list }) => (
          <tr key={color}>
            <th scope="row"><Piece type="k" color={color} role="img" aria-label={name} /></th>
            {Object.keys(RATINGS).map((rating) => <td key={rating}>{count(list, rating)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
