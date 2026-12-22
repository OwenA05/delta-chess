import { useLayoutEffect, useRef, useState } from 'react'
import { gameAccuracy } from '../lib/coach.js'
import Icon from './Icon.jsx'
import Outcome from './Outcome.jsx'

const RESULTS = { Won: 'won', Draw: 'draw', Lost: 'lost' }
const WORDS = { Won: 'won', Draw: 'drawn', Lost: 'lost' }
const SIDES = { top: 14, right: 14, left: 46 }
const average = (list) => list.reduce((total, value) => total + value, 0) / list.length
const day = (time) => (time ? new Date(time).toLocaleDateString([], { dateStyle: 'medium' }) : '')

// Your accuracy in every game, oldest first, with a line for how it's going. `phase` only
// counts one part of the game. Click a game to open it.
export default function AccuracyChart({ records, phase, onReview }) {
  const box = useRef(null)
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 })
  const [picked, setPicked] = useState(null) // the game you're pointing at
  const wasPicked = useRef(null) // on a touch screen, the first tap picks a game and the second opens it

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => setSize({ width: contentRect.width, height: contentRect.height }))
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])

  const games = records
    .map((record) => ({ record, value: gameAccuracy(record, phase) }))
    .filter(({ value }) => value !== null)
    .reverse()
  const last = games.length - 1
  const dates = games.length ? [day(games[0].record.playedAt), day(games[last].record.playedAt)] : []
  const showDates = dates[0] !== dates[1]
  const edge = { ...SIDES, bottom: showDates ? 30 : 10 }
  const lowest = Math.min(90, Math.floor(Math.min(...games.map(({ value }) => value)) / 10) * 10)
  const gap = 100 - lowest > 50 ? 20 : 100 - lowest > 20 ? 10 : 5
  const ticks = Array.from({ length: Math.floor((100 - lowest) / gap) + 1 }, (_, i) => 100 - i * gap)
  const x = (index) => edge.left + (last ? index / last : 0.5) * (width - edge.left - edge.right)
  const y = (value) => edge.top + ((100 - value) / (100 - lowest)) * (height - edge.top - edge.bottom)

  // Single games jump around a lot, so the line is the average of the games on both sides.
  const reach = Math.min(20, Math.round(games.length / 10))
  const trend = games.map((_, i) => average(games.slice(Math.max(0, i - reach), i + reach + 1).map(({ value }) => value)))
  const line = trend.map((value, i) => `${x(i)},${y(value)}`).join(' ')
  const dot = Math.max(2.5, Math.min(5, (width / games.length) * 0.5))

  const nearest = (event) => {
    const { left } = box.current.getBoundingClientRect()
    const share = (event.clientX - left - edge.left) / (width - edge.left - edge.right)
    return Math.max(0, Math.min(last, Math.round(share * last)))
  }
  const now = picked === null ? null : games[Math.min(picked, last)]
  const open = () => now && onReview({ record: now.record, ply: 0 })
  const press = (event) => {
    const index = { ArrowLeft: (picked ?? last + 1) - 1, ArrowRight: (picked ?? last - 1) + 1, Home: 0, End: last }[event.key]
    if (index !== undefined) setPicked(Math.max(0, Math.min(last, index)))
    else if (event.key === 'Enter') open()
    else if (event.key === 'Escape') setPicked(null)
    else return
    event.preventDefault()
  }
  const describe = ({ record, value }) => `${record.result} against ${record.opponent.name}, ${value.toFixed(0)}%`

  return (
    <section className="chart">
      <div className="chart-head">
        <h2><Icon name="trend" size={24} /> Accuracy</h2>
        <ul className="key">
          {Object.entries(RESULTS).map(([result, name]) => {
            const count = records.filter((record) => record.result === result).length
            return count > 0 && <li key={result}><svg viewBox="-7 -7 14 14" width="14" height="14" aria-hidden="true"><circle className={name} r="5" /></svg> {count} {WORDS[result]}</li>
          })}
        </ul>
      </div>
      <div
        className="plot"
        ref={box}
        tabIndex={0}
        role="slider"
        aria-label="Accuracy in each game. Press Enter to open one"
        aria-valuemin={1}
        aria-valuemax={Math.max(1, games.length)}
        aria-valuenow={now ? games.indexOf(now) + 1 : Math.max(1, games.length)}
        aria-valuetext={games.length ? describe(now ?? games[last]) : 'No games'}
        onKeyDown={press}
        onBlur={() => setPicked(null)}
        onPointerDown={(event) => {
          wasPicked.current = event.pointerType === 'mouse' ? nearest(event) : picked
          setPicked(nearest(event))
        }}
        onPointerMove={(event) => event.pointerType === 'mouse' && setPicked(nearest(event))}
        onPointerLeave={(event) => event.pointerType === 'mouse' && setPicked(null)}
        onClick={(event) => wasPicked.current === nearest(event) && open()}
      >
        {width > 0 && games.length > 0 && (
          <svg width={width} height={height} aria-hidden="true">
            {ticks.map((tick) => (
              <g key={tick}>
                <line className="grid-line" x1={edge.left} x2={width - edge.right} y1={y(tick)} y2={y(tick)} />
                <text x={edge.left - 10} y={y(tick)} dy="0.35em" textAnchor="end">{tick}%</text>
              </g>
            ))}
            {showDates && (
              <>
                <text x={edge.left} y={height - 6}>{dates[0]}</text>
                <text x={width - edge.right} y={height - 6} textAnchor="end">{dates[1]}</text>
              </>
            )}
            {now && <line className="cross" x1={x(games.indexOf(now))} x2={x(games.indexOf(now))} y1={edge.top} y2={height - edge.bottom} />}
            {games.map(({ record, value }, i) => <circle key={record.id} className={RESULTS[record.result]} cx={x(i)} cy={y(value)} r={games[i] === now ? dot + 3 : dot} />)}
            {games.length > 1 && <polyline className="trend" points={line} />}
          </svg>
        )}
        {now && (
          <div className="tip" style={x(games.indexOf(now)) < width / 2 ? { left: x(games.indexOf(now)) + 14 } : { right: width - x(games.indexOf(now)) + 14 }}>
            <Outcome result={RESULTS[now.record.result]} color={now.record.color} />
            <strong>{now.value.toFixed(0)}%</strong>
            <span>{now.record.opponent.name}</span>
            <span className="line">{day(now.record.playedAt)}</span>
          </div>
        )}
      </div>
    </section>
  )
}
