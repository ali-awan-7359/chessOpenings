import { getState, setSetting } from './store'

/** Site colours, the default first. The palettes are in style.css under [data-theme]. `board` is the board that goes with each; `bar` tints the phone's status bar. */
export const THEMES = [
  { id: 'charcoal', name: 'Charcoal', board: 'vinyl', bar: '#1b1a18' },
  { id: 'green', name: 'Club green', board: 'vinyl', bar: '#102a21' },
  { id: 'midnight', name: 'Midnight', board: 'slate', bar: '#0e1626' },
  { id: 'rosewood', name: 'Rosewood', board: 'walnut', bar: '#241512' },
  { id: 'daylight', name: 'Daylight', board: 'vinyl', bar: '#e6e2d7' },
]
export const themeById = (id: string) => THEMES.find((t) => t.id === id) ?? THEMES[0]

/** Changes the site colours, and the board with them unless the player picked a board of their own. */
export function pickTheme(id: string) {
  const { theme, board } = getState().settings
  setSetting({ theme: id, board: board === themeById(theme).board ? themeById(id).board : board })
}
