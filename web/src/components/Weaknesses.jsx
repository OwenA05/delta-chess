import { useMemo, useState } from 'react'
import { findWeaknesses, PHASES, phaseStats } from '../lib/coach.js'
import { TACTICS } from '../lib/tactics.js'
import Icon from './Icon.jsx'
import Mistake from './Mistake.jsx'

const MOST_CARDS = 3
const ENOUGH = 3 // fewer mistakes than this could be bad luck
const MOST_LISTED = 12

// Your biggest weaknesses with examples, and a table of every mistake.
export default function Weaknesses({ records, mistakes, onReview, onPractice }) {
  const phases = useMemo(() => phaseStats(records), [records])
  const groups = useMemo(() => findWeaknesses(mistakes), [mistakes])
  const [picked, setPicked] = useState(null) // { kind, phase } from the table
  const [all, setAll] = useState(false)

  const top = groups.filter(({ kind, mistakes: list }) => kind !== 'quiet' && list.length >= ENOUGH).slice(0, MOST_CARDS)
  const kinds = Object.keys(TACTICS)
    .map((kind) => ({ kind, list: mistakes.filter((mistake) => mistake.kind === kind) }))
    .filter(({ list }) => list.length)
    .sort((a, b) => (a.kind === 'quiet') - (b.kind === 'quiet') || b.list.length - a.list.length)
  const worst = phases.filter(({ moves }) => moves >= 50).sort((a, b) => a.accuracy - b.accuracy)[0]
  const listed = picked && mistakes.filter(({ kind, phase }) => kind === picked.kind && (!picked.phase || phase === picked.phase))

  const cell = (kind, phase, list) => {
    if (!list.length) return null
    const isPicked = picked?.kind === kind && picked.phase === phase
    return (
      <button
        aria-pressed={isPicked}
        aria-label={`${TACTICS[kind].name}${phase ? `, ${PHASES[phase].toLowerCase()}` : ''}: ${list.length}. Show them`}
        onClick={() => {
          setPicked(isPicked ? null : { kind, phase })
          setAll(false)
        }}
      >
        {list.length}
      </button>
    )
  }

  return (
    <>
      {top.length > 0 && (
        <div className="weaknesses">
          {top.map((group) => <Weakness key={group.key} group={group} onReview={onReview} onPractice={onPractice} />)}
        </div>
      )}

      <section>
        <div className="scroll">
          <table className="mistakes">
            <thead>
              <tr><th scope="col">Mistakes</th>{Object.values(PHASES).map((name) => <th scope="col" key={name}>{name}</th>)}<th scope="col">All</th></tr>
            </thead>
            <tbody>
              {kinds.map(({ kind, list }) => (
                <tr key={kind}>
                  <th scope="row">{TACTICS[kind].name}</th>
                  {Object.keys(PHASES).map((phase) => <td key={phase}>{cell(kind, phase, list.filter((mistake) => mistake.phase === phase))}</td>)}
                  <td>{cell(kind, undefined, list)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Accuracy</th>
                {phases.map(({ phase, accuracy }) => (
                  <td key={phase} className={worst?.phase === phase ? 'worst' : undefined}>{accuracy === null ? '' : `${accuracy.toFixed(0)}%`}</td>
                ))}
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
        {listed && (
          <>
            <div className="examples">
              {(all ? listed : listed.slice(0, MOST_LISTED)).map((mistake) => (
                <Mistake key={`${mistake.record.id}-${mistake.ply}`} mistake={mistake} onReview={onReview} />
              ))}
            </div>
            {listed.length > MOST_LISTED && !all && <button onClick={() => setAll(true)}>Show all {listed.length}</button>}
          </>
        )}
      </section>
    </>
  )
}

function Weakness({ group, onReview, onPractice }) {
  const { kind, side, mistakes, key } = group
  const [shown, setShown] = useState(0)
  const mistake = mistakes[Math.min(shown, mistakes.length - 1)]
  const puzzles = mistakes.filter(({ puzzle }) => puzzle).length
  const step = (by) => setShown((shown + by + mistakes.length) % mistakes.length)
  return (
    <article className="weakness">
      <h3 title={TACTICS[kind].tip}>{TACTICS[kind][side]}</h3>
      <Mistake mistake={mistake} onReview={onReview} />
      <div className="weakness-buttons">
        <button onClick={() => step(-1)} aria-label="Previous example"><Icon name="back" /></button>
        <span>{shown + 1}/{mistakes.length}</span>
        <button onClick={() => step(1)} aria-label="Next example"><Icon name="next" /></button>
        {puzzles > 0 && <button className="primary" onClick={() => onPractice({ key, title: TACTICS[kind][side] })}>Practice</button>}
      </div>
    </article>
  )
}
