import { CURRENT_NAME } from '../../scripts/opponents/index.js'
import Icon from './Icon.jsx'
import WhoAreYou from './WhoAreYou.jsx'

const DOORS = [
  { tab: 'play', name: 'Play Delta' },
  { tab: 'puzzles', name: 'Puzzles' },
  { tab: 'review', name: 'Review' },
  { tab: 'coach', name: 'Coach' },
  { tab: 'train', name: 'Train' },
  { tab: 'evolve', name: 'Evolve' },
  { tab: 'lessons', name: 'Lessons' },
  { tab: 'matches', name: 'Matches' },
]

// The first page: who you are, and the way to everything else.
export default function Home({ active, onGo }) {
  return (
    <main className="home" hidden={!active}>
      <h2>Can you beat <span>{CURRENT_NAME}</span>?</h2>
      <WhoAreYou />
      <div className="doors">
        {DOORS.map(({ tab, name }) => (
          <button key={tab} className={tab === 'play' ? 'primary' : undefined} onClick={() => onGo(tab)}>
            <Icon name={tab} size={40} /> {name}
          </button>
        ))}
      </div>
    </main>
  )
}
