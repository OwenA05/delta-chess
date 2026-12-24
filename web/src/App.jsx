import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import Home from './components/Home.jsx'
import Icon from './components/Icon.jsx'
import Logo from './components/Logo.jsx'
import PageError from './components/PageError.jsx'
import Settings from './components/Settings.jsx'
import { useArchive } from './lib/archive.js'
import { useChampion } from './lib/champion.js'
import famousGame from './lib/carlsen-ding-2024.pgn?raw'
import { readGame } from './lib/game.js'
import { Me, sameName, useMe } from './lib/me.js'

// Each page is a file of its own, loaded when you first open it.
const Archive = lazy(() => import('./components/Archive.jsx'))
const Coach = lazy(() => import('./components/Coach.jsx'))
const Delta = lazy(() => import('./components/Delta.jsx'))
const Endless = lazy(() => import('./components/Endless.jsx'))
const Play = lazy(() => import('./components/Play.jsx'))
const Review = lazy(() => import('./components/Review.jsx'))

// These used to be pages of their own.
const OLD_TABS = ['train', 'evolve', 'lessons', 'matches']

export default function App() {
  // Remembered, because the page reloads when Delta gets new eyes.
  const [tab, setTab] = useState(() => {
    const last = sessionStorage.getItem('tab') ?? 'home'
    return OLD_TABS.includes(last) ? 'delta' : last
  })
  useEffect(() => sessionStorage.setItem('tab', tab), [tab])
  const [review, setReview] = useState(() => ({ key: 0, game: readGame(famousGame) }))
  // The pages you've opened. They stay loaded, so switching tabs never loses your place.
  const opened = useRef(new Set()).current
  opened.add(tab)
  const archive = useArchive({ grade: ['play', 'review', 'delta'].some((name) => opened.has(name)) })
  const { champion, loadError } = useChampion()
  const you = useMe()
  const settings = useRef(null)

  // `color` is the side to show at the bottom. Without it, look for your name. `ply` is the
  // place to start at, and `lines` are its grades, if it has some.
  const load = (pgn, color, { ply, lines } = {}) => {
    const game = readGame(pgn)
    const isYou = ({ name }) => name === 'You' || sameName(name, you.me?.name) // 'You' in games against Delta
    const flipped = color ? color === 'b' : isYou(game.black)
    for (const side of ['white', 'black']) if (you.me && isYou(game[side])) game[side] = { ...game[side], name: you.me.name }
    setReview(({ key }) => ({ key: key + 1, game, flipped, ply, lines }))
  }

  const go = (name) => {
    if (name === 'settings') return settings.current.showModal()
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

  const tabButton = (name, label, icon = name) => (
    <button className="tab" aria-current={tab === name ? 'page' : undefined} onClick={() => setTab(name)}>
      <Icon name={icon} /> {label}
    </button>
  )

  const page = (name, content) =>
    opened.has(name) && (
      <PageError active={tab === name}>
        <Suspense fallback={null}>{content}</Suspense>
      </PageError>
    )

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
          {tabButton('review', 'Review')}
          {tabButton('coach', 'Coach')}
          {tabButton('delta', 'Delta', 'phoenix')}
          <Settings dialog={settings} />
        </nav>
      </header>

      <Home active={tab === 'home'} onGo={go} />

      {loadError && (
        <p className="error banner" role="alert">
          Couldn't open the champion Delta, so this page can't start. {loadError}
        </p>
      )}
      {champion && page('play', <Play active={tab === 'play'} archive={archive} champion={champion} onReview={openReview} />)}
      {page('puzzles', <Endless active={tab === 'puzzles'} />)}
      {page('coach', <Coach active={tab === 'coach'} onReview={reviewCoachGame} />)}
      {page('delta', <Delta active={tab === 'delta'} archive={archive} champion={champion} onReview={openReview} />)}
      {page('review', <Review key={review.key} game={review.game} startFlipped={review.flipped} startPly={review.ply} savedLines={review.lines} active={tab === 'review'} onLoad={load} pastGames={pastGames} />)}
    </Me>
  )
}
