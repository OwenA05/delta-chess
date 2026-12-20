// Opening names and book moves, from Lichess's public list. `npm run book` makes book.json.
import { Chess } from 'chess.js'
import BOOK from './book.json' with { type: 'json' }
import { positionKey } from './position.js'

const inBook = (fen) => positionKey(fen) in BOOK.positions

// Follows a game through the book, in the form { name, eco, ply, book, left }:
//   ply    how many moves had been played when the opening got its name
//   book   for each move, whether it led to a book position
//   left   the index of the first move that left the book for good, or null if none did
export function findOpening(moves) {
  const book = moves.map((move) => inBook(move.after))
  const last = book.lastIndexOf(true)
  const found = { name: null, eco: null, ply: 0, book, left: last + 1 < moves.length ? last + 1 : null }
  for (let i = last; i >= 0; i--) {
    const name = BOOK.names[BOOK.positions[positionKey(moves[i].after)]]
    if (name) return { ...found, eco: name.slice(0, 3), name: name.slice(4), ply: i + 1 }
  }
  return found
}

// The book moves in a position.
export const bookMoves = (fen) => new Chess(fen).moves({ verbose: true }).filter((move) => inBook(move.after))

// Labels book moves in a list of ratings from reviewMoves. A book move that's a real mistake
// keeps its rating as a warning.
export function labelBook(moves, reviews) {
  return reviews.map((review, i) => {
    if (!review || !inBook(moves[i].after)) return review
    const bad = ['mistake', 'blunder'].includes(review.rating)
    return { ...review, rating: bad ? review.rating : 'book', book: true }
  })
}
