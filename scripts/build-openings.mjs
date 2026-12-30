// Turns the Lichess TSV files into src/data/openings.json.
// Each row is [eco, name, "e4 e5 Nf3", epd]. An illegal move fails the build.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { Chess } from 'chess.js'

const root = new URL('..', import.meta.url)
const rows = []
for (const f of 'abcde') {
  const [, ...lines] = readFileSync(new URL(`data/${f}.tsv`, root), 'utf8').trim().split('\n')
  for (const line of lines) {
    const [eco, name, pgn] = line.split('\t')
    const chess = new Chess()
    for (const token of pgn.trim().split(/\s+/)) if (!/^\d+\.+$/.test(token)) chess.move(token)
    rows.push([eco, name, chess.history().join(' '), chess.fen().split(' ').slice(0, 4).join(' ')])
  }
}
mkdirSync(new URL('src/data/', root), { recursive: true })
writeFileSync(new URL('src/data/openings.json', root), JSON.stringify(rows))
console.log(`${rows.length} lines, ${new Set(rows.map((r) => r[3])).size} distinct positions`)
