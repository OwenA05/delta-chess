import { useState } from 'react'
import { savedSite, saveSite, SITES } from '../lib/online.js'
import OnlineGames from './OnlineGames.jsx'

const TABS = { delta: 'Delta', ...Object.fromEntries(Object.entries(SITES).map(([site, { label }]) => [site, label])) }

// Picks another game to review: one you played against Delta, or one from a chess site.
// Calls onLoad with a PGN and the color to show at the bottom.
export default function GamePicker({ onLoad, pastGames }) {
  const [tab, setTab] = useState(savedSite)

  const choose = (next) => {
    saveSite(next)
    setTab(next)
  }

  return (
    <section className="game-picker" aria-label="Pick a game to review">
      <div className="sites" role="group" aria-label="Show games from">
        {Object.entries(TABS).map(([key, label]) => (
          <button key={key} aria-pressed={tab === key} onClick={() => choose(key)}>{label}</button>
        ))}
      </div>
      {tab === 'delta' ? pastGames : <OnlineGames key={tab} site={tab} onPick={onLoad} />}
    </section>
  )
}
