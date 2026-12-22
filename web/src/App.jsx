import { useEffect, useState } from 'react'
import Archive from './components/Archive.jsx'
import Coach from './components/Coach.jsx'
import Endless from './components/Endless.jsx'
import Evolve from './components/Evolve.jsx'
import GamePicker from './components/GamePicker.jsx'
import Home from './components/Home.jsx'
import Icon from './components/Icon.jsx'
import Lessons from './components/Lessons.jsx'
import Logo from './components/Logo.jsx'
import Matches from './components/Matches.jsx'
import Play from './components/Play.jsx'
import Review from './components/Review.jsx'
import Settings from './components/Settings.jsx'
import Train from './components/Train.jsx'
import { useArchive } from './lib/archive.js'
import { useChampion } from './lib/champion.js'
import { readGame } from './lib/game.js'
import { Me, sameName, useMe } from './lib/me.js'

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
  const [tab, setTab] = useState(() => sessionStorage.getItem('tab') ?? 'home')
  useEffect(() => sessionStorage.setItem('tab', tab), [tab])
  const [review, setReview] = useState(() => ({ key: 0, game: openDefaultGame() }))
  const archive = useArchive()
  const { champion, ...championship } = useChampion()
  const you = useMe()

  // `color` is the side to show at the bottom. Without it, look for your name. `ply` is the
  // place to start at, and `lines` are Stockfish's, if the game was graded before.
  const load = (pgn, color, { ply, lines } = {}) => {
    const game = readGame(pgn)
    const isYou = ({ name }) => name === 'You' || sameName(name, you.me?.name) // 'You' in games against Delta
    const flipped = color ? color === 'b' : isYou(game.black)
    for (const side of ['white', 'black']) if (you.me && isYou(game[side])) game[side] = { ...game[side], name: you.me.name }
    setReview(({ key }) => ({ key: key + 1, game, flipped, ply, lines }))
  }

  const go = (name) => {
    setTab(name)
    window.scrollTo(0, 0)
  }
  const openReview = (pgn) => {
    load(pgn)
    go('review')
  }

  const reviewCoachGame = ({ pgn, color, lines }, ply) => {
    load(pgn, color, { ply: ply + 1, lines })
    go('review')
  }

  const pastGames = (
    <Archive
      title="Past games"
      empty="No games yet"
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
    <Me value={you}>
      <header>
        <h1>
          <button className="brand" aria-current={tab === 'home' ? 'page' : undefined} title="Home" onClick={() => go('home')}>
            <Logo /> Delta Chess
          </button>
        </h1>
        <nav>
          {tabButton('play', 'Play')}
          {tabButton('puzzles', 'Puzzles')}
          {tabButton('train', 'Train')}
          {tabButton('evolve', 'Evolve')}
          {tabButton('lessons', 'Lessons')}
          {tabButton('matches', 'Matches')}
          {tabButton('review', 'Review')}
          {tabButton('coach', 'Coach')}
          <Settings />
        </nav>
      </header>

      <Home active={tab === 'home'} onGo={go} />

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

      <Endless active={tab === 'puzzles'} />
      <Coach active={tab === 'coach'} onReview={reviewCoachGame} />
      <Lessons active={tab === 'lessons'} />

      {review.game ? (
        <Review key={review.key} game={review.game} startFlipped={review.flipped} startPly={review.ply} savedLines={review.lines} active={tab === 'review'} champion={champion} onLoad={load} pastGames={pastGames} />
      ) : (
        <main className="empty" hidden={tab !== 'review'}>
          <GamePicker onLoad={load} pastGames={pastGames} />
        </main>
      )}
    </Me>
  )
}
