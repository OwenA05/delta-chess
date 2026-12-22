import { useEffect, useState } from 'react'
import { complete, crownNext } from './crown.js'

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
      .then((saved) => setChampion(complete(saved)))
      .catch((error) => setLoadError(error.message))
  }, [])

  const store = (next) => save(next).then(() => setUnsaved(false), () => setUnsaved(true))

  return {
    champion,
    loadError,
    unsaved,
    retrySave: () => store(champion),
    // Returns the new champion.
    crown: (old, weights, titleMatch) => {
      const next = crownNext(old, weights, titleMatch)
      setChampion(next)
      store(next)
      return next
    },
  }
}
