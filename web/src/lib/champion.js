import { useEffect, useState } from 'react'
import { complete } from './crown.js'
import { ask } from './site.js'

// The best Delta so far. It's the one that plays you. `npm run evolve` finds better ones.
export function useChampion() {
  const [champion, setChampion] = useState(null) // null until it has loaded
  const [loadError, setLoadError] = useState(null)

  useEffect(() => {
    ask('champion')
      .then((saved) => setChampion(complete(saved)))
      .catch((error) => setLoadError(error.message))
  }, [])

  return { champion, loadError }
}
