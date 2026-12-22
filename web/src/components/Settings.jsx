import { useState } from 'react'
import { LOOKS, setLook, useLook } from '../lib/look.js'
import { playSound, setSoundOn, soundOn } from '../lib/sound.js'
import Icon from './Icon.jsx'
import { Piece } from './pieces.jsx'

// Every card shows the real thing: that board with your pieces, or those pieces on your board.
function Picker({ kind, title }) {
  const board = useLook('board')
  const pieces = useLook('pieces')
  const picked = { board, pieces }
  return (
    <fieldset>
      <legend>{title}</legend>
      {Object.entries(LOOKS[kind]).map(([name, label]) => {
        const shown = { ...picked, [kind]: name }
        return (
          <label key={name} className="look" title={label} data-board={shown.board} data-pieces={shown.pieces}>
            <input type="radio" name={kind} aria-label={label} checked={picked[kind] === name} onChange={() => setLook(kind, name)} />
            <Piece type="n" color="b" look={shown.pieces} aria-hidden="true" />
            <Piece type="q" color="w" look={shown.pieces} aria-hidden="true" />
          </label>
        )
      })}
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
          <Picker kind="board" title="Board" />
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
          <div className="mouse-only">
            <h3>Arrows</h3>
            <p className="line">Right-click and drag. Shift or Ctrl for other colors.</p>
          </div>
        </div>
      </dialog>
    </>
  )
}
