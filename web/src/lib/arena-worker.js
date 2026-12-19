// Plays arena games away from the page. See evolution.js.

// Loading the brain takes a moment, and matches can arrive before it's ready.
const arena = import('./arena.js')

// Each opening is played twice with the colors swapped, so nobody gets lucky.
// Replies with the results for the first player: 1 won, 0.5 drew, 0 lost.
self.onmessage = async ({ data: { first, second } }) => {
  try {
    const { makeOpening, playGame } = await arena
    const opening = makeOpening()
    self.postMessage([
      playGame({ white: first, black: second, opening }),
      1 - playGame({ white: second, black: first, opening }),
    ])
  } catch (error) {
    // Throwing from a timer makes it an error the page hears about.
    setTimeout(() => {
      throw error
    })
  }
}
