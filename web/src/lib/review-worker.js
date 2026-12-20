// Reviews positions with Delta, away from the page. See reviewers.js.
import { createDelta } from './delta.js'

const SHELVES = 2 ** 17 // less room than when playing, since several of these run at once

let delta

async function answer({ weights, fen }) {
  delta ??= createDelta(weights, { shelves: SHELVES })
  const { review } = await delta
  self.postMessage(fen ? review(fen) : 'ready')
}

self.onmessage = ({ data }) => {
  // Throwing from a timer makes it an error the page hears about.
  answer(data).catch((error) =>
    setTimeout(() => {
      throw error
    }),
  )
}
