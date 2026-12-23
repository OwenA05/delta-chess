import { useContext, useRef, useState } from 'react'
import { Me } from '../lib/me.js'
import { SITES } from '../lib/online.js'

// Asks for your name on Lichess or Chess.com, and then shows who you are.
export default function WhoAreYou() {
  const { me, busy, error, join, leave } = useContext(Me)
  const [site, setSite] = useState(me?.site ?? 'chesscom')
  const [name, setName] = useState('') // always starts empty

  const changing = useRef(false) // puts the cursor in the box after you press Change

  const change = () => {
    changing.current = true
    setName('')
    leave()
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
          <button onClick={change}>Change</button>
        </div>
      ) : (
        <form onSubmit={submit}>
          <div className="sites two" role="group" aria-label="Where you play">
            {['chesscom', 'lichess'].map((key) => (
              <button type="button" key={key} aria-pressed={site === key} onClick={() => setSite(key)}>{SITES[key].label}</button>
            ))}
          </div>
          <input autoFocus={changing.current} type="text" aria-label={`Your ${SITES[site].label} username`} placeholder={`Your ${SITES[site].label} name`} autoCapitalize="none" autoComplete="off" spellCheck={false} value={name} onChange={(event) => setName(event.target.value)} />
          <button disabled={busy || !name.trim()}>{busy ? 'Loading…' : 'Go'}</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  )
}
