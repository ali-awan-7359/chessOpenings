// Picks the puzzles this site ships from the Lichess puzzle database (CC0).
//   curl -r 0-24000000 -o part.csv.zst https://database.lichess.org/lichess_db_puzzle.csv.zst
//   zstdcat part.csv.zst | npm run puzzles
// The file is in random order, so the first part of it is a fair sample.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { Chess } from 'chess.js'

const { themes: THEMES, low: LOW, high: HIGH } = JSON.parse(readFileSync('src/data/puzzles.json', 'utf8'))
const ids = Object.keys(THEMES)
const PER_BAND = 420, PER_THEME = 14, PER_OPENING = 120, MIN_OPENING = 40, DAYS = 366
const slugs = new Set(JSON.parse(readFileSync('src/data/openings.json', 'utf8')).map(([, name]) => slug(family(name))))
function family(name) { const b = name.split(':')[0].split(',')[0].trim(); return b === 'Vienna Gambit' ? 'Vienna Game' : b.startsWith("Queen's Gambit") ? b : b.replace(/ (Accepted|Declined)$/, '') }
function slug(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') }

const bands = new Map(), openings = new Map(), daily = []
let read = 0, good = 0
for await (const line of createInterface({ input: process.stdin })) {
  const [id, fen, moves, rating, deviation, popularity, plays, themes, , tags = ''] = line.split(',')
  read++
  const r = Number(rating)
  // Lichess's own marks of quality: liked, tried often, and with a rating that has settled.
  if (!(Number(popularity) >= 90 && Number(plays) >= 500 && Number(deviation) <= 90) || r < LOW || r >= HIGH) continue
  good++
  const row = [id, fen, moves, r, themes.split(' ').map((t) => ids.indexOf(t)).filter((i) => i >= 0)]
  const band = Math.floor(r / 100) * 100
  if (!bands.has(band)) bands.set(band, [])
  bands.get(band).push(row)
  const n = moves.split(' ').length
  if (r >= 1100 && r < 1700 && n >= 4 && n <= 8 && Number(popularity) >= 95 && Number(plays) >= 5000 && daily.length < DAYS) { daily.push(row); continue }
  const first = tags.split(' ')[0]
  const key = first && slug(family(first.replace(/_/g, ' ')))
  if (key && slugs.has(key)) { if (!openings.has(key)) openings.set(key, []); openings.get(key).push(row) }
}

function legal([id, fen, moves]) {
  const c = new Chess(fen)
  for (const m of moves.split(' ')) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] })
  if (moves.split(' ').length % 2) throw new Error(id + ' ends on the wrong move')
}
rmSync('public/puzzles', { recursive: true, force: true })
mkdirSync('public/puzzles/openings', { recursive: true })
let total = 0
const write = (file, rows) => { rows.forEach(legal); total += rows.length; writeFileSync(`public/puzzles/${file}.json`, '[\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n') }
const used = new Set(daily.map((r) => r[0]))
const counts = ids.map(() => 0)
for (const [band, all] of [...bands].sort((a, b) => a[0] - b[0])) {
  const rows = all.filter((r) => !used.has(r[0]))
  const pick = new Set(rows.slice(0, PER_BAND))
  ids.forEach((_, t) => { let have = [...pick].filter((r) => r[4].includes(t)).length; for (const r of rows) { if (have >= PER_THEME) break; if (!pick.has(r) && r[4].includes(t)) { pick.add(r); have++ } } })
  for (const r of pick) for (const t of r[4]) counts[t]++
  write(String(band), [...pick].sort((a, b) => a[3] - b[3]))
}
write('daily', daily)
const listed = {}
for (const [key, rows] of [...openings].sort()) if (rows.length >= MIN_OPENING) { const some = rows.slice(0, PER_OPENING).sort((a, b) => a[3] - b[3]); listed[key] = some.length; write('openings/' + key, some) }
writeFileSync('src/data/puzzle-openings.json', JSON.stringify(Object.keys(listed)) + '\n')
console.log(`${read} read, ${good} good, ${total} written; daily ${daily.length}; openings ${Object.keys(listed).length}`)
console.log(Object.fromEntries(ids.map((t, i) => [t, counts[i]])))
console.log(Object.fromEntries([...bands].sort((a, b) => a[0] - b[0]).map(([b, r]) => [b, r.length])))
