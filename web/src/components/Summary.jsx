import { accuracy, RATINGS } from '../lib/rating.js'
import Badge from './Badge.jsx'

export default function Summary({ game, reviews }) {
  const bySide = (color) => reviews.filter((review, i) => review && game.moves[i].color === color)
  const white = bySide('w')
  const black = bySide('b')
  const count = (list, rating) => list.filter((review) => review.rating === rating).length
  const score = (list) => accuracy(list.map((review) => review.loss))?.toFixed(1) ?? '–'

  return (
    <table className="summary">
      <thead>
        <tr>
          <th />
          <th>{game.white.name}</th>
          <th>{game.black.name}</th>
        </tr>
      </thead>
      <tbody>
        <tr className="accuracy">
          <th>Accuracy</th>
          <td>{score(white)}</td>
          <td>{score(black)}</td>
        </tr>
        {Object.entries(RATINGS).map(([rating, { label }]) => (
          <tr key={rating}>
            <th><Badge rating={rating} /> {label}</th>
            <td>{count(white, rating)}</td>
            <td>{count(black, rating)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
