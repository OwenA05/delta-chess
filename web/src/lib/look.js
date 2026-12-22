// The board and pieces you picked in Settings. Their colors are in look.css.
import { useSyncExternalStore } from 'react'

export const LOOKS = {
  board: { gray: 'Gray', brown: 'Brown', green: 'Green', blue: 'Blue', teal: 'Teal', red: 'Red' },
  // The shape, then the color.
  pieces: {
    'classic-black': 'Classic',
    'classic-wood': 'Classic, wood',
    'classic-gold': 'Classic, gold',
    'modern-black': 'Modern',
    'modern-wood': 'Modern, wood',
    'modern-gold': 'Modern, gold',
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
// `kind` is "board" or "pieces".
export const useLook = (kind) => useSyncExternalStore(subscribe, () => look[kind])
