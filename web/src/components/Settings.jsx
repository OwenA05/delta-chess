import { useState } from 'react'
import { LOOKS, setLook, useLook } from '../lib/look.js'
import { playSound, setSoundOn, soundOn } from '../lib/sound.js'
import Icon from './Icon.jsx'
import Logo from './Logo.jsx'
import { Piece } from './pieces.jsx'

// One choice, drawn as a card. `card` is what else the card's label needs.
function Choice({ kind, name, children, ...card }) {
  const picked = useLook(kind)
  const label = LOOKS[kind][name]
  return (
    <label title={label} {...card}>
      <input type="radio" name={kind} aria-label={label} checked={picked === name} onChange={() => setLook(kind, name)} />
      {children}
    </label>
  )
}

// Two squares of a board on every card, looking just like they would if you picked it.
function Picker({ kind, title }) {
  const picked = { board: useLook('board'), texture: useLook('texture'), pieces: useLook('pieces') }
  return (
    <fieldset>
      <legend>{title}</legend>
      {Object.keys(LOOKS[kind]).map((name) => {
        const { board, texture, pieces } = { ...picked, [kind]: name }
        const showPieces = kind !== 'texture' // they would only hide it
        return (
          <Choice key={name} kind={kind} name={name} className="look" data-board={board} data-texture={texture}>
            <span className="light">{showPieces && <Piece type="n" color="b" look={pieces} aria-hidden="true" />}</span>
            <span className="dark">{showPieces && <Piece type="q" color="w" look={pieces} aria-hidden="true" />}</span>
          </Choice>
        )
      })}
    </fieldset>
  )
}

// A tiny page for the primary color, and the logo for the secondary one: what each changes.
function Colors({ kind, title }) {
  return (
    <fieldset className="colors">
      <legend>{title}</legend>
      {Object.keys(LOOKS[kind]).map((name) => (
        <Choice key={name} kind={kind} name={name} className="color" {...{ [`data-${kind}`]: name }}>
          {kind === 'primary' ? <span className="tiny-page"><i /><i /><i /></span> : <Logo size={30} />}
        </Choice>
      ))}
    </fieldset>
  )
}

// `dialog` is a ref, so other pages can open it too.
export default function Settings({ dialog }) {
  const [sound, setSound] = useState(soundOn)

  return (
    <>
      <button className="tab" onClick={() => dialog.current.showModal()}>
        <Icon name="settings" /> Settings
      </button>
      {/* A click on the dialog itself, and not on something in it, is a click outside the box. */}
      <dialog ref={dialog} aria-labelledby="settings-title" onClick={(event) => event.target === dialog.current && dialog.current.close()}>
        <div className="settings">
          <div className="settings-head">
            <h2 id="settings-title">Settings</h2>
            <button aria-label="Close settings" onClick={() => dialog.current.close()}><Icon name="close" /></button>
          </div>
          <div className="site-colors">
            <Colors kind="primary" title="Primary" />
            <Colors kind="secondary" title="Secondary" />
          </div>
          <Picker kind="board" title="Board" />
          <Picker kind="texture" title="Texture" />
          <Picker kind="pieces" title="Pieces" />
          <label className="check">
            Move sounds
            <input
              type="checkbox"
              checked={sound}
              onChange={(event) => {
                setSoundOn(event.target.checked)
                setSound(event.target.checked)
                playSound('move-self')
              }}
            />
          </label>
        </div>
      </dialog>
    </>
  )
}
