import { useEffect, useRef, useState } from 'react'
import { THINK_MS } from '../lib/delta.js'
import { createThinker } from '../lib/thinker.js'
import { describeThought, thoughtScore } from '../lib/thoughts.js'

// Asks Delta what it would play next. Give it a new `key` for each position.
export default function AskDelta({ game, ply, champion }) {
  const [answer, setAnswer] = useState(null) // null, 'thinking', 'failed' or Delta's thoughts
  const thinker = useRef(null)
  useEffect(() => () => thinker.current?.stop(), [])

  const after = game.moves[ply] // the move that was really played, if any
  const color = game.fens[ply].split(' ')[1]

  const ask = () => {
    setAnswer('thinking')
    thinker.current = createThinker()
    thinker.current
      .choose(game.moves.slice(0, ply).map(({ san }) => san), {
        thinkMs: THINK_MS,
        weights: champion.weights,
        start: game.fens[0],
      })
      .then(setAnswer, () => setAnswer('failed'))
      .finally(() => thinker.current.stop())
  }

  if (!answer) return <button onClick={ask}>What would Delta play here?</button>
  if (answer === 'thinking') return <p className="line">Delta is thinking…</p>
  if (answer === 'failed') return <p className="error" role="alert">Delta hit a problem while thinking.</p>
  return (
    <div>
      <p className="best">
        Next, Delta would play <strong>{answer.san}</strong> <span className="score">{thoughtScore(answer, color)}</span>
        {after?.san === answer.san && <span className="muted">the move that was played</span>}
      </p>
      <p className="line">{describeThought(answer, color)}</p>
    </div>
  )
}
