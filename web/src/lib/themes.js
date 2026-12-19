// The color themes. The colors themselves are in themes.css.
export const THEMES = {
  neutral: 'Neutral',
  midnight: 'Midnight',
  river: 'River Delta',
  notebook: 'Notebook',
  walnut: 'Walnut',
}
const DEFAULT = 'neutral'

export function savedTheme() {
  const saved = localStorage.getItem('theme')
  return Object.hasOwn(THEMES, saved) ? saved : DEFAULT
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme
  localStorage.setItem('theme', theme)
}
