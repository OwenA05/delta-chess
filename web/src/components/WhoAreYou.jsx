import { useContext, useRef, useState } from 'react'
import { Me } from '../lib/me.js'
import { savedUsername, SITES } from '../lib/online.js'

// Asks for your name on Lichess or Chess.com, and then shows who you are.
export default function WhoAreYou() {
  const { me, busy, error, join, leave } = useContext(Me)
  const [site, setSite] = useState(() => me?.site ?? (savedUsername('lichess') && !savedUsername('chesscom') ? 'lichess' : 'chesscom'))
  const [name, setName] = useState(() => me?.name ?? savedUsername(site))

  const changing = useRef(false) // puts the cursor in the box after you press Change

  const choose = (next) => {
    setSite(next)
    setName(savedUsername(next) || name)
  }
  const submit = (event) => {
    event.preventDefault()
    join(site, name.trim())
  }

  return (
    <section className="who-are-you" aria-label="Your account">
      {me ? (
        <div className="account">
          <strong>{me.name}</strong>
          <span className="line">{[SITES[me.site].label, me.rating].filter(Boolean).join(' · ')}</span>
          <button onClick={() => { changing.current = true; leave() }}>Change</button>
        </div>
      ) : (
        <form onSubmit={submit}>
          <div className="sites two" role="group" aria-label="Where you play">
            {['chesscom', 'lichess'].map((key) => (
              <button type="button" key={key} aria-pressed={site === key} onClick={() => choose(key)}>{SITES[key].label}</button>
            ))}
          </div>
          <input autoFocus={changing.current} type="text" aria-label={`Your ${SITES[site].label} username`} placeholder={`Your ${SITES[site].label} name`} autoCapitalize="none" autoComplete="off" spellCheck={false} value={name} onChange={(event) => setName(event.target.value)} />
          <button className="primary" disabled={busy || !name.trim()}>{busy ? 'Loading…' : 'Go'}</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  )
}
