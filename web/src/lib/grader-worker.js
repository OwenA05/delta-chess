// Grades positions with Delta, away from the page. See grader.js.
import { createDelta } from './delta.js'

const SHELVES = 2 ** 17 // less room than when playing, since several of these run at once

let delta

async function answer({ fen, how }) {
  delta ??= createDelta(undefined, { shelves: SHELVES })
  const { grade } = await delta
  self.postMessage(fen ? grade(fen, how) : 'ready')
}

self.onmessage = ({ data }) => {
  // Throwing from a timer makes it an error the page hears about.
  answer(data).catch((error) =>
    setTimeout(() => {
      throw error
    }),
  )
}
