// The board, its texture and the pieces you picked in Settings. Their colors are in look.css.
import { useSyncExternalStore } from 'react'

export const LOOKS = {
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
// `kind` is "board", "texture" or "pieces".
export const useLook = (kind) => useSyncExternalStore(subscribe, () => look[kind])
