import { useContext, useEffect, useState } from 'react'
import { Me } from '../lib/me.js'
import { savedSite, saveSite, SITES } from '../lib/online.js'
import OnlineGames from './OnlineGames.jsx'

const TABS = { delta: 'Delta', ...Object.fromEntries(Object.entries(SITES).map(([site, { label }]) => [site, label])) }

// Picks another game to review: one you played against Delta, or one from a chess site.
// Calls onLoad with a PGN and the color to show at the bottom.
export default function GamePicker({ onLoad, pastGames }) {
  const { me } = useContext(Me)
  const [tab, setTab] = useState(savedSite)
  useEffect(() => setTab(savedSite()), [me?.site, me?.name])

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
      {tab === 'delta' ? pastGames : <OnlineGames key={`${tab} ${me?.name}`} site={tab} onPick={onLoad} />}
    </section>
  )
}
