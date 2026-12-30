// Checks the built HTML the way a crawler sees it, without running any JavaScript.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const origin = 'https://chessopens.vercel.app'
const fileOf = (path) => (path === '/' ? 'dist/index.html' : `dist${path}/index.html`)
const urls = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1].slice(origin.length))
const seen = { title: new Map(), description: new Map() }
const linked = new Set()
const long = []
for (const path of urls) {
  const html = readFileSync(fileOf(path), 'utf8')
  const one = (re, what) => { const all = [...html.matchAll(re)]; assert.equal(all.length, 1, `${path}: ${all.length} × ${what}`); return all[0][1] }
  const title = one(/<title>(.*?)<\/title>/g, 'title')
  const description = one(/<meta name="description" content="(.*?)"/g, 'description')
  for (const [k, v] of [['title', title], ['description', description]]) {
    assert.ok(!seen[k].has(v), `${path} and ${seen[k].get(v)} share a ${k}`)
    seen[k].set(v, path)
  }
  if (title.length > 75) long.push(path)
  assert.equal(one(/<link rel="canonical" href="(.*?)"/g, 'canonical'), origin + path)
  one(/<h1[ >](.*?)<\/h1>/g, 'h1')
  assert.ok(!/noindex/.test(html), path)
  for (const m of html.matchAll(/ld\+json">(.*?)<\/script>/g)) JSON.parse(m[1])
  for (const m of html.matchAll(/<a [^>]*href="(\/[^"?]*)/g)) { linked.add(m[1]); assert.ok(existsSync(fileOf(m[1])), `${path} links to missing ${m[1]}`) }
}
for (const p of urls) assert.ok(linked.has(p), `nothing links to ${p}`)
for (const p of ['practice/index', 'progress/index', '404']) assert.match(readFileSync(`dist/${p}.html`, 'utf8'), /noindex/)
for (const f of ['robots.txt', 'og.png', 'icon-192.png', 'icon-512.png', 'site.webmanifest']) assert.ok(existsSync('dist/' + f), f)
console.log(`ok   ${urls.length} pages: unique titles and descriptions, one h1, no broken or orphan links (${long.length} titles over 75 characters)`)
