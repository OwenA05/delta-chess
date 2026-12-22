// Who you are on the chess site you play on. You say it once on the Home page, and every
// other page uses it. The name is remembered by the browser, and your newest games are
// fetched each time the website opens.
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { saveSite, saveUsername, SITES } from './online.js'

const NEWEST = 70 // enough for the coach to have 50 after the short ones are dropped
const KEY = 'me'

function savedMe() {
  try {
    const { site, name, rating } = JSON.parse(localStorage.getItem(KEY))
    return site in SITES && name ? { site, name, rating } : null
  } catch {
    return null
  }
}
export const sameName = (a, b) => Boolean(a && b) && a.toLowerCase() === b.toLowerCase()

export function useMe() {
  const [me, setMe] = useState(savedMe) // { site, name, rating }
  const [found, setFound] = useState(null) // { games, note }, once they're here
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const request = useRef(null)

  const load = async (site, typed) => {
    request.current?.abort()
    const { signal } = (request.current = new AbortController())
    setBusy(true)
    setError(null)
    try {
      const result = await SITES[site].find(typed, signal, NEWEST)
      if (signal.aborted) return
      const you = result.games[0]?.you // spelled the way the site does
      const next = { site, name: you?.name ?? typed, rating: you?.rating }
      localStorage.setItem(KEY, JSON.stringify(next))
      saveUsername(site, next.name)
      setMe(next)
      setFound(result)
    } catch (problem) {
      if (signal.aborted) return
      setError(problem.message)
    }
    setBusy(false)
  }

  useEffect(() => {
    if (me) load(me.site, me.name)
    return () => request.current?.abort()
  }, [])

  return {
    me,
    found,
    busy,
    error,
    join: (site, name) => {
      saveSite(site) // so Review opens on your list
      return load(site, name)
    },
    leave: () => {
      request.current?.abort()
      localStorage.removeItem(KEY)
      setMe(null)
      setFound(null)
      setBusy(false)
      setError(null)
    },
  }
}

export const Me = createContext({ me: null, found: null, busy: false })
export const useYourName = () => useContext(Me).me?.name ?? 'You'
