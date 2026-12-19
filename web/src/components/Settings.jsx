import { useRef, useState } from 'react'
import { playSound, setSoundOn, soundOn } from '../lib/sound.js'
import { applyTheme, savedTheme, THEMES } from '../lib/themes.js'
import Icon from './Icon.jsx'
import { Piece } from './pieces.jsx'

// Setting data-theme on a preview gives it that theme's colors.
const Preview = ({ theme }) => (
  <span className="theme-preview" data-theme={theme} aria-hidden="true">
    <span className="light"><Piece type="n" color="b" /></span>
    <span className="dark"><Piece type="q" color="w" /></span>
    <span className="dark" />
    <span className="light"><Piece type="p" color="w" /></span>
  </span>
)

export default function Settings() {
  const dialog = useRef(null)
  const [theme, setTheme] = useState(savedTheme)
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
          <fieldset>
            <legend>Theme</legend>
            {Object.entries(THEMES).map(([name, label]) => (
              <label key={name} className="theme">
                <input
                  type="radio"
                  name="theme"
                  checked={theme === name}
                  onChange={() => {
                    applyTheme(name)
                    setTheme(name)
                  }}
                />
                <Preview theme={name} />
                {label}
              </label>
            ))}
          </fieldset>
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
            <h3>Drawing arrows</h3>
            <p className="line">Right-click and drag on the board. Hold Shift or Ctrl for other colors, and click to clear them.</p>
          </div>
        </div>
      </dialog>
    </>
  )
}
