// Plays match games away from the page. See match.js.
import { Chess } from 'chess.js'
import { createChampion, OPPONENTS } from '../../scripts/opponents/index.js'

// Loading this takes a moment, and the first message can arrive before it's ready.
const arena = import('./arena.js')

const LONGEST_GAME = 400

// Returns 1 if White won, 0 if Black won, or 0.5 for a draw.
function playGame(white, black, opening, thinkMs) {
  const chess = new Chess()
  opening.forEach((move) => chess.move(move))
  for (let i = opening.length; i < LONGEST_GAME && !chess.isGameOver(); i++) {
    const { from, to, promotion } = (chess.turn() === 'w' ? white : black)(chess, thinkMs)
    chess.move({ from, to, promotion })
  }
  if (!chess.isCheckmate()) return 0.5
  return chess.turn() === 'b' ? 1 : 0
}

let players

// Each opening is played twice with the colors swapped, so nobody gets lucky. Replies
// with the champion's result after each game, and `last` when it's free again.
async function play({ weights, opponent, thinkMs }) {
  players ??= Promise.all([createChampion(weights), OPPONENTS[opponent].create(weights)])
  const [champion, rival] = await players
  const { makeOpening } = await arena
  const opening = makeOpening()
  self.postMessage({ result: playGame(champion, rival, opening, thinkMs) })
  self.postMessage({ result: 1 - playGame(rival, champion, opening, thinkMs), last: true })
}

self.onmessage = ({ data }) => {
  // Throwing from a timer makes it an error the page hears about.
  play(data).catch((error) =>
    setTimeout(() => {
      throw error
    }),
  )
}
