import { useCallback, useEffect, useState } from 'react'

const CHECK_EVERY_MS = 1000

const PROBLEMS = {
  400: "That can't be started. Are there any lessons saved yet?",
  409: 'Something else is already running, or it just finished.',
}

// What's going on with the lessons in the Delta tab. The work itself happens in school-plugin.js.
export function useSchool(active) {
  const [school, setSchool] = useState(null) // null until it has loaded
  const [problem, setProblem] = useState(null)

  const check = useCallback(
    () =>
      fetch('/api/school')
        .then((response) => {
          if (!response.ok) throw new Error()
          return response.json()
        })
        .then(setSchool),
    [],
  )

  useEffect(() => {
    if (!active) return
    let timer
    let over = false
    const keepChecking = () =>
      check()
        .then(
          () => setProblem((current) => (current?.lost ? null : current)),
          () => setProblem({ lost: true, text: "Can't reach the site. Is it still running?" }),
        )
        .finally(() => {
          if (!over) timer = setTimeout(keepChecking, CHECK_EVERY_MS)
        })
    keepChecking()
    return () => {
      over = true
      clearTimeout(timer)
    }
  }, [active, check])

  // `request` is { action: 'start', lessons, sizes, openingStarts }, { action: 'enough' } or { action: 'stop' }.
  const tell = (request) => {
    setProblem(null)
    return fetch('/api/school', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    })
      .then((response) => {
        if (!response.ok) setProblem({ text: PROBLEMS[response.status] ?? 'Something went wrong.' })
        return check()
      })
      .catch(() => setProblem({ text: "Can't reach the site. Is it still running?" }))
  }

  return { school, problem: problem?.text, tell }
}
