import { useCallback, useEffect, useRef, useState } from 'react'

// Every contest between Deltas so far, kept in clues.jsonl. See merge.js.
export function useClues() {
  const [clues, setClues] = useState(null) // null until they have loaded
  const [problem, setProblem] = useState(null)
  const latest = useRef([]) // what a run that started a while ago should read

  useEffect(() => {
    fetch('/api/clues')
      .then((response) => {
        if (!response.ok) throw new Error()
        return response.json()
      })
      .then((saved) => {
        latest.current = saved
        setClues(saved)
      })
      .catch(() => setProblem("Couldn't open the saved clues. Check the site is running, then refresh."))
  }, [])

  const addClue = useCallback((clue) => {
    latest.current = [...latest.current, clue]
    setClues(latest.current)
    fetch('/api/clues', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(clue),
    })
      .then((response) => {
        if (!response.ok) throw new Error()
      })
      .catch(() => setProblem("Some clues couldn't be saved, so they'll be lost when this page closes."))
  }, [])

  const getClues = useCallback(() => latest.current, [])
  return { clues, problem, addClue, getClues }
}
