// Carries every named line on to about ten full moves, and counts how often each is played.
//   curl https://database.lichess.org/broadcast/list.txt | head -18 | xargs -n1 curl -O      (tournament games, CC BY-SA 4.0)
//   node scripts/build-lines.mjs <folder with the .pgn.zst files>
// A next move is the one strong players choose most, as long as Stockfish does not object. Where nobody has been, Stockfish picks.
import { spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { Chess } from 'chess.js'

const STRONG = 2200, PLIES = 24, TARGET = 20, MORE = 4, SETTLE = 6, ENOUGH = 3, DEPTH = 14, SLACK = 50
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'
const epd = (fen) => fen.split(' ').slice(0, 4).join(' ')
const threads = Math.max(1, Math.min(10, availableParallelism() - 4))

if (!isMainThread) {
  // Count one file. Each run of moves is played out once and then remembered.
  const root = { at: START, next: new Map(), n: 0 }
  const play = (node, san) => { let to = node.next.get(san); if (!to) { const c = new Chess(node.at + ' 0 1'); c.move(san); node.next.set(san, (to = { at: epd(c.fen()), next: new Map(), n: 0 })) } return to }
  let head = {}, games = 0
  const cat = spawn('zstdcat', [workerData])
  for await (const line of createInterface({ input: cat.stdout })) {
    if (line[0] === '[') { const m = /^\[(\w+) "(.*)"\]/.exec(line); if (m) { if (m[1] === 'Event') head = {}; head[m[1]] = m[2] } continue }
    if (!line.startsWith('1.') || head.SetUp || head.FEN || (head.Variant && head.Variant !== 'Standard') || !(head.WhiteElo >= STRONG && head.BlackElo >= STRONG)) continue
    const moves = line.slice(0, 6000).replace(/\{[^}]*\}?/g, ' ').split(/\s+/).filter((t) => /^[a-hKQRBNO]/.test(t)).slice(0, PLIES)
    if (moves.length < 10) continue
    let node = root
    try { for (const t of moves) { node.n++; node = play(node, t.replace(/[?!]+$/, '')) } node.n++; games++ } catch { /* a broken score */ }
  }
  const seen = new Map()
  const walk = (node) => { let s = seen.get(node.at); if (!s) seen.set(node.at, (s = { n: 0, moves: {} })); s.n += node.n; for (const [san, to] of node.next) { s.moves[san] = (s.moves[san] ?? 0) + to.n; walk(to) } }
  walk(root)
  const named = new Set(JSON.parse(readFileSync('src/data/openings.json', 'utf8')).map((r) => r[3]))
  parentPort.postMessage({ games, seen: [...seen].filter(([at, s]) => s.n > 1 || named.has(at)) })
} else await main()

async function count(folder) {
  const all = new Map(), files = readdirSync(folder).filter((f) => f.endsWith('.zst'))
  let games = 0
  await Promise.all(Array.from({ length: threads }, async () => {
    for (let f; (f = files.shift()); ) await new Promise((done, fail) => new Worker(new URL(import.meta.url), { workerData: join(folder, f), resourceLimits: { maxOldGenerationSizeMb: 1500 } }).on('error', fail).on('message', (m) => {
      games += m.games
      for (const [at, s] of m.seen) { const a = all.get(at); if (!a) all.set(at, s); else { a.n += s.n; for (const [san, n] of Object.entries(s.moves)) a.moves[san] = (a.moves[san] ?? 0) + n } }
      done()
    }))
  }))
  return { games, all }
}

/** A few Stockfishes, and what they have already said about each position. */
function engines() {
  const dir = mkdtempSync(join(tmpdir(), 'lines-')), known = new Map(), waiting = [], idle = [], running = []
  for (const f of ['js', 'wasm']) copyFileSync(`public/engine/stockfish-19-lite-single.${f}`, join(dir, `stockfish-19-lite-single.${f}`))
  for (let i = 0; i < threads; i++) {
    const p = spawn(process.execPath, [join(dir, 'stockfish-19-lite-single.js')], { stdio: ['pipe', 'pipe', 'ignore'] }), e = { p, cp: 0, done: null }
    createInterface({ input: p.stdout }).on('line', (l) => {
      const m = / score (cp|mate) (-?\d+)/.exec(l)
      if (m) e.cp = m[1] === 'cp' ? +m[2] : +m[2] > 0 ? 10000 : -10000
      if (l.startsWith('bestmove')) { const d = e.done; idle.push(e); d({ cp: e.cp, best: l.split(' ')[1] }); next() }
    })
    idle.push(e); running.push(p)
  }
  const next = () => { while (idle.length && waiting.length) { const e = idle.pop(), w = waiting.shift(); e.done = w.done; e.p.stdin.write(`position fen ${w.at} 0 1\ngo depth ${DEPTH}\n`) } }
  /** The score is for the side to move. */
  const ask = (at) => { if (!known.has(at)) known.set(at, new Promise((done) => { waiting.push({ at, done }); next() })); return known.get(at) }
  return { ask, known, stop() { for (const p of running) p.kill(); rmSync(dir, { recursive: true }) } }
}

/** Moves chosen last time are kept, so a new run only works out what is missing. Delete lines.json to start afresh. */
function remembered(rows) {
  const chosen = new Map(), file = 'src/data/lines.json'
  if (existsSync(file)) JSON.parse(readFileSync(file, 'utf8')).lines.forEach(([more], i) => {
    const c = new Chess(rows[i][3] + ' 0 1'), seen = new Set()
    for (const san of more ? more.split(' ') : []) { const at = epd(c.fen()); c.move(san); const to = epd(c.fen()); if (seen.has(to)) break; seen.add(at); if (!chosen.has(at)) chosen.set(at, Promise.resolve({ san, at: to })) }
  })
  return chosen
}

async function main() {
  const [folder, cache] = process.argv.slice(2)
  if (!folder) throw new Error('Which folder has the games?')
  const { games, all } = cache && existsSync(cache) ? (({ games, all }) => ({ games, all: new Map(all) }))(JSON.parse(readFileSync(cache, 'utf8'))) : await count(folder)
  if (cache && !existsSync(cache)) writeFileSync(cache, JSON.stringify({ games, all: [...all].filter(([, s]) => s.n > 1) }))
  console.log(`${games} games between players rated ${STRONG} or more, ${all.size} positions`)
  const rows = JSON.parse(readFileSync('src/data/openings.json', 'utf8')), sf = engines(), chosen = remembered(rows), from = { players: 0, stockfish: 0 }
  /** The best move that does not go back to a position the line has already had. */
  async function another(at, seen) {
    const all = await Promise.all(new Chess(at + ' 0 1').moves({ verbose: true }).map(async (m) => ({ san: m.san, at: epd(m.after), cp: seen.has(epd(m.after)) ? Infinity : new Chess(m.after).isGameOver() ? 0 : (await sf.ask(epd(m.after))).cp })))
    return all.sort((a, b) => a.cp - b.cp)[0]
  }
  const choose = (at) => { if (!chosen.has(at)) chosen.set(at, pick(at)); return chosen.get(at) }
  async function pick(at) {
    const board = new Chess(at + ' 0 1')
    if (board.isGameOver()) return null
    const { cp, best } = await sf.ask(at)
    for (const [san, n] of Object.entries(all.get(at)?.moves ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 3)) {
      if (n < ENOUGH) break
      const c = new Chess(at + ' 0 1'); c.move(san)
      if (c.isCheckmate() || -(await sf.ask(epd(c.fen()))).cp >= cp - SLACK) { from.players++; return { san, at: epd(c.fen()) } }
    }
    const m = board.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] })
    from.stockfish++
    return { san: m.san, at: epd(board.fen()) }
  }
  let done = 0
  const out = await Promise.all(rows.map(async ([, , moves, end]) => {
    const n = moves.split(' ').length, target = Math.max(TARGET, n + MORE), more = [], c = new Chess(), seen = new Set([START])
    for (const san of moves.split(' ')) { c.move(san); seen.add(epd(c.fen())) }
    // Do not stop in the middle of a trade.
    for (let at = end; n + more.length < target || (/[x+]/.test(more.at(-1)) && n + more.length < target + SETTLE); ) {
      let next = await choose(at)
      if (next && seen.has(next.at)) next = await another(at, seen)
      if (!next) break
      more.push(next.san); seen.add((at = next.at))
    }
    if (++done % 500 === 0) console.log(`${done} of ${rows.length}`)
    return [more.join(' '), all.get(end)?.n ?? 0]
  }))
  sf.stop()
  // One entry for each row of openings.json, in the same order.
  writeFileSync('src/data/lines.json', `{"games":${games},"lines":[\n${out.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`)
  console.log(`${out.length} lines; next moves chosen by players ${from.players}, by Stockfish ${from.stockfish}`)
}
