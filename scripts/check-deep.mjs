// Checks every hand-written line with Stockfish: legal, no blunders in main lines, traps really win.
// Runs a few engines side by side. Usage: npm run deep
import { spawn } from 'node:child_process'
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { Chess } from 'chess.js'
import { deep } from '../src/lib/deep.ts'

const dir = mkdtempSync(join(tmpdir(), 'deep-'))
for (const f of ['js', 'wasm']) copyFileSync(`public/engine/stockfish-19-lite-single.${f}`, join(dir, `stockfish-19-lite-single.${f}`))
const jobs = Object.entries(deep).flatMap(([family, list]) => list.map((d) => ({ family, ...d })))
const total = jobs.length
let bad = 0

async function worker() {
  const p = spawn(process.execPath, [join(dir, 'stockfish-19-lite-single.js')], { stdio: ['pipe', 'pipe', 'ignore'] })
  let buf = '', cp = 0, best = '', done
  p.stdout.on('data', (d) => {
    buf += d
    const lines = buf.split('\n'); buf = lines.pop()
    for (const l of lines) {
      const m = /score (cp|mate) (-?\d+)/.exec(l)
      if (m) cp = m[1] === 'cp' ? +m[2] : Math.sign(+m[2] || -1) * 10000
      if (l.startsWith('bestmove')) { best = l.split(' ')[1]; done?.() }
    }
  })
  const score = (uci, white) => new Promise((r) => { done = () => r({ cp: white ? cp : -cp, best }); p.stdin.write(`position startpos moves ${uci.join(' ')}\ngo depth 14\n`) })
  for (let j; (j = jobs.shift());) {
    const chess = new Chess(), uci = [], drops = []
    try { for (const san of j.moves.split(' ')) { const m = chess.move(san); if (m.san !== san) throw new Error(`${san} should be ${m.san}`); uci.push(m.lan) } }
    catch (e) { bad++; console.log(`ILLEGAL ${j.family}: ${j.name}: ${e.message}`); continue }
    if (chess.isCheckmate()) { if ((chess.turn() === 'w' ? 'black' : 'white') !== j.trap) { bad++; console.log('WRONG SIDE MATED', j.name) } continue }
    const end = await score(uci, uci.length % 2 === 0)
    if (j.trap) { const won = j.trap === 'white' ? end.cp : -end.cp; if (won < 150) { bad++; console.log(`WEAK TRAP ${j.family}: ${j.name}: ${won}`) } continue }
    let prev = 25
    for (let i = 1; i <= uci.length; i++) {
      const s = i === uci.length ? end : await score(uci.slice(0, i), i % 2 === 0)
      const loss = i % 2 ? prev - s.cp : s.cp - prev
      if (loss > 90 && !j.risky) drops.push(`${Math.ceil(i / 2)}${i % 2 ? '.' : '…'}${j.moves.split(' ')[i - 1]} loses ${loss}`)
      prev = s.cp
    }
    if (Math.abs(end.cp) > 150 || drops.length) { bad++; console.log(`CHECK ${j.family}: ${j.name}: ends at ${end.cp} (best ${end.best}) ${drops.join('; ')}`) }
  }
  p.kill()
}
await Promise.all(Array.from({ length: Math.max(1, Math.min(8, availableParallelism() - 2)) }, worker))
rmSync(dir, { recursive: true })
console.log(`${total} lines checked, ${bad} to look at`)
process.exitCode = bad ? 1 : 0
