import { useEffect, useState } from 'react'
import { complete } from './crown.js'

// The best Delta so far. It's the one that plays you. `npm run evolve` finds better ones.
export function useChampion() {
  const [champion, setChampion] = useState(null) // null until it has loaded
  const [loadError, setLoadError] = useState(null)

  useEffect(() => {
    fetch('/api/champion')
      .then((response) => {
        if (!response.ok) throw new Error(`The site answered with error ${response.status}.`)
        return response.json()
      })
      .then((saved) => setChampion(complete(saved)))
      .catch((error) => setLoadError(error.message))
  }, [])

  return { champion, loadError }
}
