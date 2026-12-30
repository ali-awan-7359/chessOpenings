import { renderToString } from 'react-dom/server'
import { App } from './App'
import { setBuildUrl } from './lib/route'

export { headFor, pages, SITE, NAME, AUTHOR } from './lib/head'
export function render(url: string) {
  setBuildUrl(url)
  return renderToString(<App />)
}
