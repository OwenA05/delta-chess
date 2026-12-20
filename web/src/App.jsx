import { useEffect, useState } from 'react'
import Archive from './components/Archive.jsx'
import Evolve from './components/Evolve.jsx'
import Icon from './components/Icon.jsx'
import Lessons from './components/Lessons.jsx'
import LoadGame from './components/LoadGame.jsx'
import Logo from './components/Logo.jsx'
import Matches from './components/Matches.jsx'
import Play from './components/Play.jsx'
import Review from './components/Review.jsx'
import Settings from './components/Settings.jsx'
import Train from './components/Train.jsx'
import { useArchive } from './lib/archive.js'
import { useChampion } from './lib/champion.js'
import { readGame } from './lib/game.js'
import { isYou } from './lib/online.js'

// The game.pgn in the main project folder, if there is one.
const [defaultPgn] = Object.values(
  import.meta.glob('../../game.pgn', { query: '?raw', import: 'default', eager: true }),
)

function openDefaultGame() {
  try {
    return readGame(defaultPgn)
  } catch {
    return null
  }
}

export default function App() {
  // Remembered, because the page reloads when Delta gets new eyes.
  const [tab, setTab] = useState(() => sessionStorage.getItem('tab') ?? 'play')
  useEffect(() => sessionStorage.setItem('tab', tab), [tab])
  const [review, setReview] = useState(() => ({ key: 0, game: openDefaultGame() }))
  const archive = useArchive()
  const { champion, ...championship } = useChampion()

  // `color` is the side to show at the bottom. Without it, look for your name.
  const load = (pgn, color) => {
    const game = readGame(pgn)
    const flipped = color ? color === 'b' : isYou(game.black.name)
    setReview(({ key }) => ({ key: key + 1, game, flipped }))
  }

  const openReview = (pgn) => {
    load(pgn)
    setTab('review')
    window.scrollTo(0, 0) // the list of past games is below the board
  }

  const pastGames = (
    <Archive
      title="Past games"
      empty="Games you finish against Delta are saved and graded here."
      games={archive.games.filter((record) => !record.stockfishElo)}
      archive={archive}
      onReview={openReview}
    />
  )

  const tabButton = (name, label) => (
    <button className="tab" aria-current={tab === name ? 'page' : undefined} onClick={() => setTab(name)}>
      <Icon name={name} /> {label}
    </button>
  )

  // Every page stays loaded, so switching tabs never loses your place or stops training.
  return (
    <>
      <header>
        <div className="brand"><Logo /><h1>Delta Chess</h1></div>
        <nav>
          {tabButton('play', 'Play')}
          {tabButton('train', 'Train')}
          {tabButton('evolve', 'Evolve')}
          {tabButton('lessons', 'Lessons')}
          {tabButton('matches', 'Matches')}
          {tabButton('review', 'Review')}
          <Settings />
        </nav>
      </header>

      {championship.loadError && (
        <p className="error banner" role="alert">
          Couldn't open the champion Delta, so this page can't start. {championship.loadError}
        </p>
      )}
      {champion && (
        <>
          <Play active={tab === 'play'} archive={archive} champion={champion} onReview={openReview} />
          <Train active={tab === 'train'} archive={archive} champion={champion} onReview={openReview} />
          <Evolve active={tab === 'evolve'} champion={champion} {...championship} />
          <Matches active={tab === 'matches'} champion={champion} />
        </>
      )}

      <Lessons active={tab === 'lessons'} />

      {review.game ? (
        <Review key={review.key} game={review.game} startFlipped={review.flipped} active={tab === 'review'} champion={champion} onLoad={load} pastGames={pastGames} />
      ) : (
        <main className="empty" hidden={tab !== 'review'}>
          <p>There's no readable game.pgn in the project folder. Load a game to start.</p>
          <LoadGame onLoad={load} open />
          {pastGames}
        </main>
      )}
    </>
  )
}
