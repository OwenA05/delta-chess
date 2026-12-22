// What you picked in Settings: the colors of the website, the board and the pieces. The colors
// themselves are in look.css.
import { useSyncExternalStore } from 'react'

export const LOOKS = {
  primary: { gray: 'Gray', black: 'Black', blue: 'Blue', teal: 'Teal', green: 'Green', brown: 'Brown', red: 'Red', purple: 'Purple' },
  secondary: { gold: 'Gold', orange: 'Orange', red: 'Red', pink: 'Pink', purple: 'Purple', blue: 'Blue', teal: 'Teal', green: 'Green' },
  board: { gray: 'Gray', brown: 'Brown', green: 'Green', blue: 'Blue', teal: 'Teal', red: 'Red', purple: 'Purple', gold: 'Gold' },
  texture: { plain: 'Plain', marble: 'Marble', wood: 'Wood', stone: 'Stone' },
  // Classic and Modern are drawn in pieces.jsx. The others are pictures in public/looks.
  pieces: {
    classic: 'Classic',
    modern: 'Modern',
    chessnut: 'Chessnut',
    celtic: 'Celtic',
    fantasy: 'Fantasy',
    spatial: 'Spatial',
    papercut: 'Papercut',
    cartoon: 'Cartoon',
  },
}

const look = {}
const listeners = new Set()

export function setLook(kind, name) {
  look[kind] = name
  document.documentElement.dataset[kind] = name
  localStorage.setItem(kind, name)
  listeners.forEach((listener) => listener())
}

for (const [kind, names] of Object.entries(LOOKS)) {
  const saved = localStorage.getItem(kind)
  setLook(kind, Object.hasOwn(names, saved) ? saved : Object.keys(names)[0])
}

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
// `kind` is one of the names in LOOKS, like "board".
export const useLook = (kind) => useSyncExternalStore(subscribe, () => look[kind])
