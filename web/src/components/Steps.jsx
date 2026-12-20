import { useEffect } from 'react'
import Icon from './Icon.jsx'

// Buttons, and the arrow keys, for stepping through a game. `ply` is how many moves are
// on the board now, and `last` how many there are.
// `children` can add more buttons to the row.
export default function Steps({ ply, last, active, onGo, children }) {
  const go = (target) => onGo(Math.max(0, Math.min(last, target)))

  useEffect(() => {
    const onKey = (event) => {
      if (!active || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.target.closest('input, select, dialog')) return
      const target = { ArrowLeft: ply - 1, ArrowRight: ply + 1, Home: 0, End: last }[event.key]
      if (target === undefined) return
      event.preventDefault()
      go(target)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const button = (icon, label, target, disabled) => (
    <button type="button" onClick={() => go(target)} disabled={disabled} aria-label={label} title={label}>
      <Icon name={icon} />
    </button>
  )
  return (
    <div className="steps">
      {button('first', 'First move', 0, ply === 0)}
      {button('back', 'Previous move', ply - 1, ply === 0)}
      {button('next', 'Next move', ply + 1, ply === last)}
      {button('last', 'Last move', last, ply === last)}
      {children}
    </div>
  )
}
