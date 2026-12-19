// Keeping score, and telling a better player from a lucky one.
export const emptyScore = () => ({ wins: 0, draws: 0, losses: 0 })
export const gamesIn = ({ wins, draws, losses }) => wins + draws + losses
export const pointsIn = ({ wins, draws }) => wins + draws / 2
export const percent = (score) => `${((100 * pointsIn(score)) / gamesIn(score)).toFixed(1)}%`

// `result` is 1 for a win, 0.5 for a draw and 0 for a loss.
export const addResult = (score, result) => {
  if (result === 1) score.wins++
  else if (result === 0) score.losses++
  else score.draws++
}

// At 1.64, a challenger that's only equal gets through about 1 time in 20.
const PROOF_NEEDED = 1.64

// Did this score beat 50% by more than luck would explain?
export function provenBetter(score) {
  const games = gamesIn(score)
  const average = pointsIn(score) / games
  const spread = (score.wins * (1 - average) ** 2 + score.draws * (0.5 - average) ** 2 + score.losses * average ** 2) / games
  if (!spread) return average > 0.5 // won every single game
  return (average - 0.5) / Math.sqrt(spread / games) >= PROOF_NEEDED
}
