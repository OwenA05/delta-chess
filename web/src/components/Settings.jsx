import { useState } from 'react'
import { LOOKS, setLook, useLook } from '../lib/look.js'
import { playSound, setSoundOn, soundOn } from '../lib/sound.js'
import Icon from './Icon.jsx'
import Logo from './Logo.jsx'
import { Piece } from './pieces.jsx'

// Every card shows the real thing: what you'd get by picking it.
function Picker({ kind, title }) {
  const picked = { board: useLook('board'), texture: useLook('texture'), pieces: useLook('pieces') }
  return (
    <fieldset>
      <legend>{title}</legend>
      {Object.entries(LOOKS[kind]).map(([name, label]) => {
        const shown = { ...picked, [kind]: name }
        return (
          <label key={name} className="look" title={label} data-board={shown.board} data-texture={shown.texture}>
            <input type="radio" name={kind} aria-label={label} checked={picked[kind] === name} onChange={() => setLook(kind, name)} />
            {['light', 'dark'].map((square) => (
              <span key={square} className={square}>
                {/* Pieces would only hide the texture. */}
                {kind !== 'texture' && <Piece type={square === 'light' ? 'n' : 'q'} color={square === 'light' ? 'b' : 'w'} look={shown.pieces} aria-hidden="true" />}
              </span>
            ))}
          </label>
        )
      })}
    </fieldset>
  )
}

// A tiny page for the primary color, and the logo for the secondary one: what each changes.
function Colors({ kind, title }) {
  const picked = useLook(kind)
  return (
    <fieldset className="colors">
      <legend>{title}</legend>
      {Object.entries(LOOKS[kind]).map(([name, label]) => (
        <label key={name} className="color" title={label} {...{ [`data-${kind}`]: name }}>
          <input type="radio" name={kind} aria-label={label} checked={picked === name} onChange={() => setLook(kind, name)} />
          {kind === 'primary' ? <span className="tiny-page"><i /><i /><i /></span> : <Logo size={30} />}
        </label>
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
