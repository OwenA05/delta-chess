import { useMemo, useState } from 'react'
import { findWeaknesses, PHASES, phaseStats, totalAccuracy } from '../lib/coach.js'
import { TACTICS } from '../lib/tactics.js'
import AccuracyChart from './AccuracyChart.jsx'
import Icon from './Icon.jsx'
import Mistake from './Mistake.jsx'
import MistakeBars from './MistakeBars.jsx'

const MOST_CARDS = 3
const ENOUGH = 3 // fewer mistakes than this could be bad luck
const MOST_LISTED = 12
const percent = (value) => (value === null ? '–' : `${value.toFixed(0)}%`)

// How well you play, the mistakes you make, and your biggest weaknesses with examples.
export default function Weaknesses({ records, mistakes, onReview, onPractice }) {
  const parts = useMemo(() => [{ phase: null, accuracy: totalAccuracy(records) }, ...phaseStats(records)], [records])
  const groups = useMemo(() => findWeaknesses(mistakes), [mistakes])
  const [phase, setPhase] = useState(null) // null is the whole game
  const [picked, setPicked] = useState(null) // the kind of mistake to show
  const [all, setAll] = useState(false)

  const top = groups.filter(({ kind, mistakes: list }) => kind !== 'quiet' && list.length >= ENOUGH).slice(0, MOST_CARDS)
  const listed = picked && mistakes.filter((mistake) => mistake.kind === picked && (!phase || mistake.phase === phase))

  const pick = (kind) => {
    setPicked(kind)
    setAll(false)
  }
  const choosePhase = (next) => {
    setPhase(next)
    if (picked && next && !mistakes.some((mistake) => mistake.kind === picked && mistake.phase === next)) pick(null)
  }

  return (
    <>
      <div className="insights">
        <div className="phases" role="group" aria-label="Part of the game">
          {parts.map(({ phase: name, accuracy }) => (
            <button key={name ?? 'all'} aria-pressed={phase === name} onClick={() => choosePhase(name)}>
              <strong>{percent(accuracy)}</strong> {name ? PHASES[name] : 'All moves'}
            </button>
          ))}
        </div>
        <AccuracyChart records={records} phase={phase} onReview={onReview} />
        {mistakes.length > 0 && <MistakeBars mistakes={mistakes} phase={phase} picked={picked} onPick={pick} />}
      </div>

      {listed ? (
        <section>
          <div className="chart-head">
            <h2>{TACTICS[picked].name}</h2>
            <button onClick={() => pick(null)} aria-label="Close" title="Close"><Icon name="close" /></button>
          </div>
          <div className="examples">
            {(all ? listed : listed.slice(0, MOST_LISTED)).map((mistake) => (
              <Mistake key={`${mistake.record.id}-${mistake.ply}`} mistake={mistake} onReview={onReview} />
            ))}
          </div>
          {listed.length > MOST_LISTED && !all && <button onClick={() => setAll(true)}>Show all {listed.length}</button>}
        </section>
      ) : top.length > 0 && (
        <div className="weaknesses">
          {top.map((group) => <Weakness key={group.key} group={group} onReview={onReview} onPractice={onPractice} />)}
        </div>
      )}
    </>
  )
}

function Weakness({ group, onReview, onPractice }) {
  const { kind, side, mistakes, key } = group
  const [shown, setShown] = useState(0)
  const mistake = mistakes[Math.min(shown, mistakes.length - 1)]
  const puzzles = mistakes.filter(({ puzzle, punish }) => puzzle || punish).length
  const step = (by) => setShown((shown + by + mistakes.length) % mistakes.length)
  return (
    <article className="weakness">
      <h3 title={TACTICS[kind].tip}>{TACTICS[kind][side]}</h3>
      <Mistake mistake={mistake} onReview={onReview} />
      <div className="weakness-buttons">
        <button onClick={() => step(-1)} aria-label="Previous example"><Icon name="back" /></button>
        <span>{shown + 1}/{mistakes.length}</span>
        <button onClick={() => step(1)} aria-label="Next example"><Icon name="next" /></button>
        {puzzles > 0 && <button className="practice" onClick={() => onPractice({ key, title: TACTICS[kind][side] })}><Icon name="puzzles" /> Practice</button>}
      </div>
    </article>
  )
}
