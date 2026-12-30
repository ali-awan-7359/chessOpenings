// Writes one real HTML file per page, plus sitemap.xml, robots.txt and 404.html, into dist/.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { headFor, pages, render, SITE, NAME, AUTHOR } from '../dist-ssr/entry-server.js'

const template = readFileSync('dist/index.html', 'utf8')
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const fill = (html, marker, text) => {
  if (!html.includes(marker)) throw new Error(`index.html is missing ${marker}`)
  return html.replace(marker, () => text)
}

function html(url) {
  const h = headFor(url)
  const tags = [
    `<meta name="description" content="${esc(h.description)}" />`,
    `<meta name="author" content="${esc(AUTHOR.name)}" />`,
    h.index ? '<meta name="robots" content="index, follow, max-image-preview:large" />' : '<meta name="robots" content="noindex, follow" />',
    ...(h.index ? [`<link rel="canonical" href="${SITE}${h.path}" />`] : []),
    ...Object.entries({ 'og:type': 'website', 'og:site_name': NAME, 'og:locale': 'en_GB', 'og:title': h.title, 'og:description': h.description, 'og:url': SITE + h.path,
      'og:image': `${SITE}/og.png`, 'og:image:width': '1200', 'og:image:height': '630', 'og:image:alt': 'A chess board after the first moves of the Ruy Lopez' })
      .map(([k, v]) => `<meta property="${k}" content="${esc(v)}" />`),
    '<meta name="twitter:card" content="summary_large_image" />',
    ...h.ld.map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`),
  ]
  // Personal pages depend on saved progress, so they ship empty and load in the browser.
  const body = h.index || h.path === '/404' ? render(url) : ''
  let out = fill(template, '<title>Chess Openings Trainer</title>', `<title>${esc(h.title)}</title>`)
  out = fill(out, '<!--head-->', tags.join('\n    '))
  return fill(out, '<!--app-->', body)
}

for (const url of pages) {
  const file = url === '/' ? 'dist/index.html' : `dist${url}/index.html`
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, html(url))
}
writeFileSync('dist/404.html', html('/404'))
const listed = pages.filter((p) => headFor(p).index)
writeFileSync('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map((p) => `  <url><loc>${SITE}${p}</loc></url>`).join('\n')}\n</urlset>\n`)
writeFileSync('dist/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`)
rmSync('dist-ssr', { recursive: true })
console.log(`${pages.length} pages written, ${listed.length} in the sitemap`)
