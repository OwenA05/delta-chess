import { useEffect, useState } from 'react'
import { DELTA_VERSION } from './version.js'
import { ORIGINAL_WEIGHTS } from './weights.js'

// Adds what isn't saved: a name for the game records, and a starting number for
// anything the eyes have learned to notice since this champion was crowned.
const complete = (saved) => ({
  ...saved,
  version: saved.generation ? `${DELTA_VERSION}-gen${saved.generation}` : DELTA_VERSION,
  weights: { ...ORIGINAL_WEIGHTS, ...saved.weights },
})

const ORIGINAL = { generation: 0, weights: ORIGINAL_WEIGHTS, titleMatch: null, past: [] }

async function save({ version, ...champion }) {
  const response = await fetch('/api/champion', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(champion),
  })
  if (!response.ok) throw new Error()
}

// The best Delta so far. It's the one that plays you and trains.
export function useChampion() {
  const [champion, setChampion] = useState(null) // null until it has loaded
  const [loadError, setLoadError] = useState(null)
  const [unsaved, setUnsaved] = useState(false)

  useEffect(() => {
    fetch('/api/champion')
      .then((response) => {
        if (!response.ok) throw new Error(`The site answered with error ${response.status}.`)
        return response.json()
      })
      .then((saved) => setChampion(complete(saved ?? ORIGINAL)))
      .catch((error) => setLoadError(error.message))
  }, [])

  const store = (next) => save(next).then(() => setUnsaved(false), () => setUnsaved(true))

  return {
    champion,
    loadError,
    unsaved,
    retrySave: () => store(champion),
    // Returns the new champion. Earlier ones are kept in the file, in `past`.
    crown: (old, weights, titleMatch) => {
      const { generation, weights: oldWeights, titleMatch: oldMatch, past } = old
      const next = complete({
        generation: generation + 1,
        crownedAt: new Date().toISOString(),
        weights,
        titleMatch,
        past: [...past, { generation, weights: oldWeights, titleMatch: oldMatch }],
      })
      setChampion(next)
      store(next)
      return next
    },
  }
}
