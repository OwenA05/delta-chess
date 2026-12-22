// How your puzzles are going right now: the last few results, and how many in a row you solved.
const BEST = 'puzzle-best'
export const SET = 10 // how many puzzles make one row of dots
const BIG = 5 // every this many in a row is worth a bigger moment

export const newRun = () => ({ results: [], streak: 0, best: Number(localStorage.getItem(BEST)) || 0 })
export const saveBest = ({ best }) => localStorage.setItem(BEST, best)

// `result` is 'solved', 'hinted' or 'missed'. A hint is there to learn from, so it doesn't end
// your streak, but it doesn't add to it either.
export function addResult({ results, streak, best }, result) {
  const now = { solved: streak + 1, hinted: streak, missed: 0 }[result]
  return { results: [...results, result], streak: now, best: Math.max(best, now) }
}

export const isBig = ({ results, streak }) => results.at(-1) === 'solved' && streak % BIG === 0

// The row of dots to show. A full row stays until you go to the next puzzle.
export const dotsOf = (results, finished) => results.slice(Math.floor((results.length - (finished ? 1 : 0)) / SET) * SET)
