// Lets Delta play below its best, so there's a fair game for everyone.
//
// A weaker Delta takes a quick look at every move, then picks one with some luck mixed
// in. Good moves are still likelier than bad ones, but the more luck, the more it slips.

// `positions` is how many it checks for each move, and `luck` is in hundredths of a pawn.
// `rating` is roughly how strong that makes it, measured in games against Stockfish's
// weaker settings. Measure again after making Delta's brain or eyes much better.
const LEVELS = {
  1: { positions: 300, luck: 260, rating: 550 },
  2: { positions: 300, luck: 140, rating: 850 },
  3: { positions: 300, luck: 95, rating: 1000 },
  4: { positions: 300, luck: 60, rating: 1150 },
  5: { positions: 500, luck: 35, rating: 1400 },
  6: { positions: 800, luck: 25, rating: 1550 },
  7: { positions: 1500, luck: 15, rating: 1900 },
  8: { positions: 3000, luck: 8, rating: 2200 },
  9: { positions: 10_000, luck: 3, rating: 2450 },
}
export const FULL_LEVEL = 10 // Delta at its best, with nothing held back

export const ratingOf = (level) => LEVELS[level]?.rating

const CHECKMATE = 5000 // more than any other score, so seeing one is always tempting

// With a big lead it slips less. Otherwise it would win everything and then wander
// around without ever giving checkmate.
const BIG_LEAD = 300
const focus = (lead) => 1 / (1 + Math.max(0, lead - BIG_LEAD) / BIG_LEAD)

// A random number that's usually small but now and then big.
const randomLuck = () => -Math.log(-Math.log(Math.random()))

// Picks a move for any level below FULL_LEVEL.
export function chooseWeakly(brain, chess, level) {
  const { positions, luck } = LEVELS[level]
  const choices = chess.moves({ verbose: true }).map(({ san, from, to, promotion }) => {
    chess.move({ from, to, promotion })
    let score
    if (chess.isCheckmate()) score = CHECKMATE
    else if (chess.isDraw()) score = 0
    else {
      const reply = brain.think(chess, { maxPositions: positions })
      score = -(reply.depth ? reply.score : brain.look(chess).score)
    }
    chess.undo()
    return { from, to, promotion, san, score: Math.max(-CHECKMATE, Math.min(CHECKMATE, score)) }
  })
  const luckNow = luck * focus(Math.max(...choices.map(({ score }) => score)))
  const feelings = choices.map(({ score }) => score + luckNow * randomLuck())
  return choices[feelings.indexOf(Math.max(...feelings))]
}
