import { useRef, useState } from 'react'
import { families } from '../lib/book'
import { MASTERED, cardKey, dayKey, isDue, parseState, setSetting, streak, update, useStore } from '../lib/store'
import { link } from '../lib/route'
import { Themes } from '../components/Themes'
import { Meter } from '../components/bits'

export const BOARDS = [['vinyl', 'Vinyl green'], ['walnut', 'Walnut'], ['slate', 'Slate blue'], ['coral', 'Coral']]

export function Progress() {
  const s = useStore()
  const [now] = useState(Date.now)
  const [note, setNote] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const cards = Object.values(s.cards)
  // Counts every practised line, from either side, so the rows add up to the total above.
  const rows = families.map((f) => ({ f, learned: [...new Set([...f.lines, ...f.deep].map((l) => l.id))].flatMap((id) => [s.cards[cardKey(id, 'white')], s.cards[cardKey(id, 'black')]]).filter(Boolean).length }))
    .filter((r) => r.learned).sort((a, b) => b.learned - a.learned)
  const week = Array.from({ length: 14 }, (_, i) => { const d = new Date(now); d.setDate(d.getDate() - 13 + i); return { d, n: s.days[dayKey(d.getTime())] ?? 0 } })
  const top = Math.max(1, ...week.map((w) => w.n))

  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url; a.download = `openings-${dayKey(Date.now())}.json`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const restore = async (f?: File) => {
    if (!f) return
    const next = parseState(await f.text())
    if (next) { update(() => next); setNote(`Restored ${Object.keys(next.cards).length} lines from the backup.`) }
    else setNote('That file is not a backup from this app. Nothing was changed.')
  }
  return (
    <>
      <h1>Progress</h1>
      <div className="strip">
        <div><b>{cards.length}</b><span>lines learned</span></div>
        <div><b>{cards.filter((c) => c.box >= MASTERED).length}</b><span>mastered</span></div>
        <div><b>{cards.filter((c) => isDue(c, now)).length}</b><span>due now</span></div>
        <div><b>{streak(s.days, now)}</b><span>day streak</span></div>
      </div>
      <section><h2>Lines practised, last 14 days</h2>
        <ol className="bars">{week.map((w) => <li key={w.d.getTime()} title={`${w.d.toLocaleDateString('en-GB')}: ${w.n}`}><b>{w.n || ''}</b><i style={{ height: `${(100 * w.n) / top}px` }} /><span>{w.d.getDate()}</span></li>)}</ol>
      </section>
      <section><h2>By opening</h2>
        {!rows.length && <p className="empty">Openings you practise show up here. <a href={link.train('mix')}>Try a mix of 10 lines</a></p>}
        <div className="rows">{rows.map((r) => <a key={r.f.slug} href={link.opening(r.f.slug)}><span>{r.f.name}</span><Meter value={r.learned} total={rows[0].learned} /><span>{r.learned} {r.learned === 1 ? 'line' : 'lines'}</span></a>)}</div>
      </section>
      <section className="settings"><h2>Settings</h2>
        <h3>Site colours</h3>
        <Themes />
        <h3>Board</h3>
        <div className="swatches" role="group" aria-label="Board colour">{BOARDS.map(([k, n]) => <button key={k} data-board={k} aria-pressed={s.settings.board === k} onClick={() => setSetting({ board: k })}><i />{n}</button>)}</div>
        <label className="check"><input id="sound" type="checkbox" checked={s.settings.sound} onChange={(e) => setSetting({ sound: e.target.checked })} />Play sounds</label>
      </section>
      <section><h2>Backup</h2>
        <p>Your progress lives in this browser only. Restoring a backup replaces what is here now.</p>
        <div className="row"><button className="btn" onClick={save}>Download backup</button><button className="btn" onClick={() => file.current?.click()}>Restore backup</button></div>
        <input ref={file} type="file" accept="application/json" hidden onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = '' }} />
        {note && <p role="status">{note}</p>}
      </section>
    </>
  )
}
