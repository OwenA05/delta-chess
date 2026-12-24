import Icon from './Icon.jsx'
import Logo from './Logo.jsx'
import WhoAreYou from './WhoAreYou.jsx'

const DOORS = [
  { tab: 'play', name: 'Play Delta' },
  { tab: 'puzzles', name: 'Puzzles' },
  { tab: 'review', name: 'Review' },
  { tab: 'coach', name: 'Coach' },
  { tab: 'delta', name: 'Delta' },
  { tab: 'settings', name: 'Settings' },
]

// The first page: who you are, and the way to everything else.
export default function Home({ active, onGo }) {
  return (
    <main className="home" hidden={!active}>
      <Logo />
      <WhoAreYou />
      <div className="doors">
        {DOORS.map(({ tab, name }) => (
          <button key={tab} onClick={() => onGo(tab)}>
            <Icon name={tab === 'delta' ? 'phoenix' : tab} size={40} /> {name}
          </button>
        ))}
      </div>
    </main>
  )
}
