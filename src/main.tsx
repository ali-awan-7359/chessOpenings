import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/wdth.css'
import '@lichess-org/chessground/assets/chessground.base.css'
import '@lichess-org/chessground/assets/chessground.cburnett.css'
import './style.css'
import { App } from './App'
import { interceptLinks } from './lib/route'

interceptLinks()
// Replaces the pre-built HTML instead of hydrating it: progress and random picks only exist in the browser.
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
