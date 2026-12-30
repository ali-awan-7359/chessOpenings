import { useMemo, useState } from 'react'
import { expand, familyBySlug, groupName, numbered, slugify, START, trainable, variationBySlug, variationName, type Line, type Side } from '../lib/book'
import { guides } from '../lib/guides'
import { summary } from '../lib/head'
import { cardKey, dueLabel, isDue, useStore } from '../lib/store'
import { link } from '../lib/route'
import { Board } from '../components/Board'
import { ScoreSheet } from '../components/ScoreSheet'
import { Pips, SideToggle } from '../components/bits'

export function Opening({ path }: { path: string }) {
  const [slug, sub] = path.split('/')
  const v = sub ? variationBySlug.get(path) : undefined
  const f = sub && !v ? undefined : familyBySlug.get(slug)
  const root = v?.root ?? f?.root
  const s = useStore()
  const [now] = useState(Date.now)
  const [side, setSide] = useState<Side>(f?.side ?? 'white')
  const [picked, setPicked] = useState<Line | undefined>(root)
  const [ply, setPly] = useState(root?.moves.length ?? 0)
  const [q, setQ] = useState('')
  const lines = useMemo(() => (f ? trainable(v?.lines ?? f.lines, side) : []), [f, v, side])
  const steps = useMemo(() => expand(picked?.moves ?? []), [picked])
  const groups = useMemo(() => {
    const m = new Map<string, Line[]>()
    for (const l of lines) {
      if (q && !`${l.name} ${l.eco} ${l.id}`.toLowerCase().includes(q.toLowerCase())) continue
      const g = groupName(l)
      m.get(g)?.push(l) ?? m.set(g, [l])
    }
    return [...m]
  }, [lines, q])
  if (!f || !picked) return <p className="empty">That opening is not in the book. <a href="/">Back to all openings</a></p>

  const pick = (l: Line) => { setPicked(l); setPly(l.moves.length) }
  const learned = lines.filter((l) => s.cards[cardKey(l.id, side)]).length
  const due = lines.filter((l) => isDue(s.cards[cardKey(l.id, side)], now)).length
  const guide = v ? undefined : guides[f.name]
  const at = steps[ply - 1]

  return (
    <div className="split">
      <div className="stage">
        <Board fen={at?.fen ?? START} side={side} last={at} check={at?.check} />
        <div className="row stepper">
          <button className="btn" onClick={() => setPly(0)} disabled={!ply}>Start</button>
          <button className="btn" onClick={() => setPly(ply - 1)} disabled={!ply}>Back</button>
          <button className="btn" onClick={() => setPly(ply + 1)} disabled={ply >= steps.length}>Forward</button>
          <a className="btn" href={link.explore(picked.moves.slice(0, ply), side)}>Explore</a>
        </div>
        <ScoreSheet title={picked.name} moves={picked.moves} ply={ply} onPick={setPly} />
        <a className="btn wide" href={link.train('l:' + picked.id, side)}>Practise this line</a>
      </div>
      <div className="side">
        <nav className="crumbs" aria-label="Breadcrumb"><a href="/">Chess openings</a>{v && <> / <a href={link.opening(f.slug)}>{f.name}</a></>}</nav>
        <h1>{v ? `${f.name}: ${v.name}` : f.name}</h1>
        <p className="meta">{v?.ecos ?? f.ecos} · {learned} of {lines.length} lines learned{due ? ` · ${due} due` : ''}</p>
        <p>{summary(f, v)}</p>
        {guide && <div className="guide"><p className="lede">{guide.idea}</p><dl><dt><i className="dot white" />White</dt><dd>{guide.white}</dd><dt><i className="dot black" />Black</dt><dd>{guide.black}</dd></dl></div>}
        <div className="row">
          <SideToggle side={side} onChange={setSide} />
          <a className="btn primary" href={link.train('f:' + (v?.slug ?? f.slug), side)}>{learned ? 'Continue practice' : 'Start practice'}</a>
        </div>
        {lines.length > 8 && <input id="lineq" type="search" aria-label="Filter lines" placeholder="Filter lines" value={q} onChange={(e) => setQ(e.target.value)} />}
        {!groups.length && <p className="empty">No lines match that filter.</p>}
        <div className="lines">
          {groups.map(([name, ls]) => (
            <section key={name}>
              <h2>{!v && variationBySlug.has(`${f.slug}/${slugify(name)}`) ? <a href={link.opening(`${f.slug}/${slugify(name)}`)}>{name}</a> : name}</h2>
              {ls.map((l) => {
                const c = s.cards[cardKey(l.id, side)]
                const rest = variationName(l).slice(name.length).replace(/^,\s*/, '')
                const base = l.id.startsWith(f.root.id + ' ') ? f.root.moves.length : 0
                return (
                  <button key={l.id} className="line" aria-pressed={picked.id === l.id} onClick={() => pick(l)}>
                    <span>{rest && <b>{rest}</b>}<span className="moves">{numbered(l.moves, base)}</span></span>
                    <span className="when"><Pips box={c?.box ?? 0} />{c ? dueLabel(c.due, now) : 'new'}</span>
                  </button>
                )
              })}
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
