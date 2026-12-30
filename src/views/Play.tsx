import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { families, popular, familyBySlug, numbered, lineAt, expand, slugify, familyName, type Side } from '../lib/book'
import { bookReport, CLOCKS, end, flag, newGame, other, parseGame, pause, play, resume, takeBack, turnOf, type Game } from '../lib/game'
import { bookReply, Engine, LEVELS } from '../lib/engine'
import { merge, nextRound, receive, sideOf, type Msg, type Shared } from '../lib/netgame'
import { newCode, Room, type Status } from '../lib/room'
import { link, navigate } from '../lib/route'
import { sound } from '../lib/sound'
import { Table } from '../components/Table'
import { Icon } from '../components/Icon'
import { MiniBoard, type Arrow } from '../components/Board'

type Mode = 'bot' | 'friend' | 'local'
type Pick = Side | 'random'
interface Prefs { mode: Mode; level: string; side: Pick; opening: string; clock: string }
interface BotGame { game: Game; me: Side | 'both'; level: string; opening: string; clock: string }

const load = (key: string, store: 'local' | 'session' = 'local'): unknown => {
  try { return JSON.parse((store === 'local' ? localStorage : sessionStorage).getItem(key) ?? 'null') } catch { return null }
}
const save = (key: string, v: unknown, store: 'local' | 'session' = 'local') => {
  try { const s = store === 'local' ? localStorage : sessionStorage; if (v === null) s.removeItem(key); else s.setItem(key, JSON.stringify(v)) } catch { /* storage is off: the game still works until a reload */ }
}
const PREFS = 'openings-play', SAVED = 'openings-game'
const toss = (p: Pick): Side => (p === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : p)

function loadPrefs(): Prefs {
  const p = (load(PREFS) ?? {}) as Partial<Prefs>
  return {
    mode: p.mode === 'friend' || p.mode === 'local' ? p.mode : 'bot',
    level: LEVELS.some((l) => l.id === p.level) ? p.level! : 'casual',
    side: p.side === 'white' || p.side === 'black' ? p.side : 'random',
    opening: p.opening && familyBySlug.has(p.opening) ? p.opening : '',
    clock: CLOCKS.some(([k]) => k === p.clock) ? p.clock! : 'none',
  }
}
function loadSaved(): BotGame | null {
  const s = load(SAVED) as BotGame | null
  const game = s && parseGame(s.game)
  if (!s || !game || game.outcome || !['white', 'black', 'both'].includes(s.me) || !LEVELS.some((l) => l.id === s.level)) return null
  return { ...s, game: pause(game.clock ? { ...game, clock: { ...game.clock, at: undefined } } : game, 0) }
}

export function Play({ code, opening, side }: { code?: string; opening?: string; side?: Side }) {
  const [current, setCurrent] = useState<BotGame>()
  if (code) return <Online key={code} code={code} />
  if (current) return <Solo key={current.game.start} initial={current} onLeave={() => setCurrent(undefined)} />
  return <Setup opening={opening} side={side} onStart={setCurrent} />
}

function Setup({ opening, side, onStart }: { opening?: string; side?: Side; onStart: (g: BotGame) => void }) {
  const [p, setP] = useState<Prefs>(() => { const d = loadPrefs(); return { ...d, opening: opening && familyBySlug.has(opening) ? opening : d.opening, side: side ?? d.side } })
  const [saved] = useState(loadSaved)
  const set = (patch: Partial<Prefs>) => setP({ ...p, ...patch })
  const chosen = familyBySlug.get(p.opening)

  const start = () => {
    save(PREFS, p)
    if (p.mode !== 'friend') { onStart({ game: resume(newGame(p.opening, p.clock), Date.now()), me: p.mode === 'local' ? 'both' : toss(p.side), level: p.level, opening: p.opening, clock: p.clock }); return }
    const code = newCode()
    const shared: Shared = { round: 1, hostSide: toss(p.side), opening: p.opening, clock: p.clock, game: newGame(p.opening, p.clock) }
    save('room:' + code, { host: true, me: newCode(), shared }, 'session')
    navigate(link.room(code))
  }
  const seg = <T extends string>(label: string, value: T, options: [T, string][], on: (v: T) => void) => (
    <fieldset><legend>{label}</legend><div className="seg fill">{options.map(([v, t]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => on(v)}>{(v === 'white' || v === 'black') && <i className={`dot ${v}`} />}{t}</button>)}</div></fieldset>
  )
  return (
    <div className="setup">
      <div className="setup-form">
        <h1>Play chess</h1>
        <p className="lede">Play a computer opponent or a friend. Start from move one, or straight from an opening you are learning.</p>
        {saved && <div className="resume"><span>You have a game in progress, move {Math.floor(saved.game.moves.length / 2) + 1}.</span><button className="btn primary" onClick={() => onStart({ ...saved, game: resume(saved.game, Date.now()) })}>Continue</button></div>}
        <div className="modes" role="group" aria-label="Opponent">
          {([['bot', 'bot', 'Computer', 'Stockfish, six strengths'], ['friend', 'friend', 'A friend', 'Send them a link'], ['local', 'device', 'Same device', 'Take turns here']] as const).map(([m, icon, t, d]) => (
            <button key={m} aria-pressed={p.mode === m} onClick={() => set({ mode: m })}><Icon name={icon} /><b>{t}</b><small>{d}</small></button>
          ))}
        </div>
        {p.mode === 'bot' && <fieldset><legend>Strength</legend><div className="levels">{LEVELS.map((l) => <button key={l.id} type="button" aria-pressed={p.level === l.id} onClick={() => set({ level: l.id })}><b>{l.name}</b><small>{l.note}</small></button>)}</div></fieldset>}
        {p.mode !== 'local' && seg<Pick>('You play', p.side, [['white', 'White'], ['random', 'Random'], ['black', 'Black']], (v) => set({ side: v }))}
        {seg('Clock', p.clock, CLOCKS.map(([k, n]) => [k, n]), (v) => set({ clock: v }))}
        <fieldset><legend><label htmlFor="opening">Start from</label></legend>
          <select id="opening" value={p.opening} onChange={(e) => set({ opening: e.target.value })}>
            <option value="">Move one</option>
            <optgroup label="Popular">{popular.map((f) => <option key={f.slug} value={f.slug}>{f.name}</option>)}</optgroup>
            <optgroup label="All openings">{[...families].sort((a, b) => a.name.localeCompare(b.name)).filter((f) => !popular.includes(f)).map((f) => <option key={f.slug} value={f.slug}>{f.name}</option>)}</optgroup>
          </select>
        </fieldset>
        <button className="btn primary big" onClick={start}>{p.mode === 'friend' ? 'Create a game link' : 'Start game'}</button>
      </div>
      <div className="setup-board"><MiniBoard fen={chosen?.root.epd ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'} side={p.side === 'black' ? 'black' : 'white'} /><p className="meta">{chosen ? `${chosen.name}: ${numbered(chosen.root.moves)}` : 'The starting position'}</p></div>
    </div>
  )
}

/** The opening's name, following the game as it goes. */
function useName(moves: string[]) {
  return useMemo(() => { const s = expand(moves); for (let i = Math.min(s.length, 40); i > 0; i--) { const l = lineAt(s[i - 1].fen); if (l) return l.name } }, [moves])
}

function Result({ game, me, names }: { game: Game; me: Side | 'both'; names: Record<Side, string> }) {
  const o = game.outcome!
  const tone = me === 'both' || !o.winner ? '' : o.winner === me ? 'good' : 'bad'
  const text = !o.winner ? 'Draw' : me === 'both' ? `${names[o.winner]} wins` : o.winner === me ? 'You won' : 'You lost'
  return <div className={`coach ${tone}`} role="status"><strong>{text}</strong><span>By {o.reason}.</span></div>
}
function Report({ game }: { game: Game }) {
  const r = useMemo(() => bookReport(game.moves), [game.moves])
  const slug = r.name && slugify(familyName(r.name))
  const next = game.moves[r.known]
  return (
    <div className="report">
      <h2>{r.name ?? 'No named opening'}</h2>
      <p>{next && r.known ? `${numbered([...game.moves.slice(0, r.known), next], r.known)} left the book.${r.options.length ? ` Known moves there: ${r.options.join(', ')}.` : ' The named lines end there.'}` : r.known ? 'The whole game stayed in the book.' : 'This game left the book straight away.'}</p>
      <div className="row">{slug && familyBySlug.has(slug) && <a className="btn" href={link.train('f:' + slug)}>Practise this opening</a>}<a className="btn" href={link.explore(game.moves)}>Go through the game</a></div>
    </div>
  )
}

function Solo({ initial, onLeave }: { initial: BotGame; onLeave: () => void }) {
  const [g, setG] = useState(initial.game)
  const [me, setMe] = useState(initial.me)
  const [error, setError] = useState('')
  const [arrows, setArrows] = useState<Arrow[]>([])
  const [hinting, setHinting] = useState(false)
  const [tried, setTried] = useState(0)
  const [sure, setSure] = useState(false)
  const engine = useRef<Engine>(null)
  const level = LEVELS.find((l) => l.id === initial.level)!
  const bot = me === 'both' ? undefined : other(me)
  const thinking = !!bot && !g.outcome && turnOf(g) === bot
  const name = useName(g.moves)
  const names = { white: me === 'both' ? 'White' : me === 'white' ? 'You' : `Stockfish, ${level.name}`, black: me === 'both' ? 'Black' : me === 'black' ? 'You' : `Stockfish, ${level.name}` }

  useEffect(() => () => { engine.current?.close(); engine.current = null }, [])
  useEffect(() => { save(SAVED, g.outcome ? null : { ...initial, me, game: g }) }, [g, me, initial])
  useEffect(() => { if (g.outcome) sound.done() }, [g.outcome])

  const make = useCallback((san: string) => { sound.move(san); setArrows([]); setG((x) => play(x, san, Date.now()) ?? x) }, [])
  useEffect(() => {
    if (!thinking) return
    let live = true
    const began = Date.now()
    const answer = (san: string) => setTimeout(() => { if (live) make(san) }, Math.max(0, 450 - (Date.now() - began)))
    const known = bookReply(g.moves, initial.opening)
    if (known) answer(known)
    else (engine.current ??= new Engine()).search(g.moves, level).then((uci) => {
      if (!live || !uci) return
      const fen = expand(g.moves).at(-1)?.fen
      answer(toSan(fen, uci))
    }).catch(() => { if (live) setError('The computer opponent did not load. Check your connection and try again.') })
    return () => { live = false }
  }, [thinking, g.moves, level, make, tried, initial.opening])

  const hint = async () => {
    setHinting(true)
    try {
      const at = g.moves
      const uci = await (engine.current ??= new Engine()).search(at, LEVELS[5])
      if (uci) setG((x) => { if (x.moves === at) setArrows([{ from: uci.slice(0, 2), to: uci.slice(2, 4) }]); return x })
    } catch { setError('The hint did not load. Check your connection and try again.') }
    setHinting(false)
  }
  const again = () => { if (me !== 'both') setMe(other(me)); setArrows([]); setSure(false); setG(resume(newGame(initial.opening, initial.clock), Date.now())) }
  const back = me === 'both' ? g.moves.length > g.start : takeBack(g, me, 0) !== g

  return (
    <Table game={g} me={me} names={names} arrows={arrows} onMove={make} onFlag={(s) => setG((x) => flag(x, s, Date.now()))}>
      <h1>{name ?? 'New game'}</h1>
      {g.outcome ? <Result game={g} me={me} names={names} /> : (
        <div className={`coach ${error ? 'bad' : ''}`} role="status"><strong>{error || (thinking ? <>Thinking<i className="dots" /></> : me === 'both' ? `${names[turnOf(g)]} to move` : 'Your move')}</strong></div>
      )}
      <div className="row">
        {g.outcome ? <><button className="btn primary" onClick={again} autoFocus>{me === 'both' ? 'Play again' : 'Rematch, swap sides'}</button><button className="btn" onClick={onLeave}>New game</button></> : <>
          {error && <button className="btn primary" onClick={() => { setError(''); setTried(tried + 1) }}>Try again</button>}
          <button className="btn" disabled={!back} onClick={() => { setArrows([]); setG((x) => (me === 'both' ? { ...x, moves: x.moves.slice(0, -1) } : takeBack(x, me, Date.now()))) }}>Take back</button>
          {me !== 'both' && <button className="btn" disabled={thinking || hinting} onClick={hint}>{hinting ? 'Looking…' : 'Hint'}</button>}
          {sure ? <><button className="btn danger" onClick={() => setG((x) => end(x, { winner: other(me === 'both' ? turnOf(x) : me), reason: 'resignation' }, Date.now()))}>Yes, resign</button><button className="btn" onClick={() => setSure(false)}>Keep playing</button></> : <button className="btn" onClick={() => setSure(true)}>Resign</button>}
        </>}
      </div>
      {g.outcome && <Report game={g} />}
    </Table>
  )
}

const toSan = (fen: string | undefined, uci: string) => {
  const c = new Chess(fen)
  return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
}

/** Send time left, never a time of day: two devices' clocks can disagree. */
const snapshot = (s: Shared): Msg => ({ t: 'sync', shared: { ...s, game: pause(s.game, Date.now()) } })

interface Seat { host: boolean; me: string; guest?: string; shared?: Shared }
function Online({ code }: { code: string }) {
  const key = 'room:' + code
  const seat = useRef<Seat>(null)
  seat.current ??= (load(key, 'session') as Seat | null) ?? { host: false, me: newCode() }
  const { host } = seat.current
  const [shared, setShared] = useState<Shared | undefined>(seat.current.shared)
  const latest = useRef(shared)
  const [status, setStatus] = useState<Status>('opening')
  const [offer, setOffer] = useState<{ draw?: 'mine' | 'theirs'; again?: 'mine' | 'theirs' }>({})
  const [note, setNote] = useState('')
  const [sure, setSure] = useState(false)
  const [copied, setCopied] = useState(false)
  const room = useRef<Room>(null)

  // The ref is the truth; messages can arrive between renders.
  const commit = useCallback((s: Shared) => {
    const before = latest.current
    if (before && s.round !== before.round) { setOffer({}); setSure(false); setNote('') }
    if (before && s.game.moves.length > before.game.moves.length) { sound.move(s.game.moves.at(-1)); setOffer((o) => ({ ...o, draw: undefined })); setNote('') }
    if (s.game.outcome && !before?.game.outcome) sound.done()
    latest.current = s
    setShared(s)
    seat.current = { ...seat.current!, shared: s }
    save(key, seat.current, 'session')
  }, [key])
  const edit = useCallback((fn: (g: Game) => Game) => { const s = latest.current; if (s) commit({ ...s, game: fn(s.game) }) }, [commit])

  useEffect(() => {
    save(key, seat.current, 'session')
    const onMessage = (m: Msg) => {
      const s = latest.current
      if (m.t === 'sync') { const next = merge(s, m.shared, Date.now()); if (next !== s || !s) commit({ ...next, game: resume(next.game, Date.now()) }); return }
      if (!s) return
      if (m.t === 'draw' && m.round === s.round && !s.game.outcome) {
        if (m.a === 'offer') setOffer((o) => ({ ...o, draw: 'theirs' }))
        else if (m.a === 'decline') { setOffer((o) => ({ ...o, draw: undefined })); setNote('Your friend declined the draw.') }
        else if (offers.current.draw === 'mine') edit((g) => end(g, { reason: 'agreement' }, Date.now()))
        return
      }
      if (m.t === 'rematch' && m.round === s.round && s.game.outcome) {
        if (m.a === 'offer' && offers.current.again !== 'mine') setOffer((o) => ({ ...o, again: 'theirs' }))
        else if (m.a !== 'decline' && offers.current.again === 'mine') startNext()
        return
      }
      const next = receive(s, m, sideOf(s, !host), Date.now())
      if (next !== s) commit(next)
      // Out of step: ask to compare games.
      else if (m.t === 'move' && m.round === s.round && m.n !== s.game.moves.length - 1) room.current?.send(snapshot(s))
    }
    // Both sides compute the same next round, so the order of messages does not matter.
    const startNext = () => { const s = latest.current!; const n = nextRound(s); commit({ ...n, game: resume(n.game, Date.now()) }); room.current?.send({ t: 'rematch', round: s.round, a: 'accept' }) }
    const r = new Room({
      code, host, me: seat.current!.me,
      seat: { get: () => seat.current!.guest ?? null, set: (id) => { seat.current = { ...seat.current!, guest: id }; save(key, seat.current, 'session') } },
      onMessage, onOpen: () => { const s = latest.current; if (s) { commit({ ...s, game: resume(s.game, Date.now()) }); r.send(snapshot(latest.current!)) } },
      onStatus: (st) => { setStatus(st); if (st === 'lost') edit((g) => pause(g, Date.now())) },
    })
    room.current = r
    return () => { r.close(); room.current = null }
  }, [code, host, key, commit, edit])
  const offers = useRef(offer)
  offers.current = offer

  const url = typeof location === 'undefined' ? '' : location.origin + link.room(code)
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { setNote('Copying is blocked here. Select the link and copy it yourself.') } }

  if (status === 'unsupported' || status === 'full')
    return <div className="notice"><h1>{status === 'full' ? 'This game is full' : 'Not available in this browser'}</h1><p>{status === 'full' ? 'Two people are already playing here. Start your own game and send them the link.' : 'Playing a friend needs a browser with WebRTC. Try a current version of Chrome, Firefox or Safari.'}</p><div className="row"><a className="btn primary" href={link.play()}>Start a new game</a></div></div>
  if (!shared || (host && !seat.current.guest && status !== 'connected'))
    return (
      <div className="notice">
        <h1>{host ? 'Invite your friend' : 'Joining the game'}</h1>
        <p>{host ? 'Send this link. The game starts as soon as they open it. Keep this page open.' : <>Waiting for your friend’s browser<i className="dots" /> They need to have the game page open.</>}</p>
        {host && <div className="invite"><input id="invite" readOnly value={url} aria-label="Game link" onFocus={(e) => e.target.select()} /><button className="btn primary" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>{typeof navigator !== 'undefined' && 'share' in navigator && <button className="btn" onClick={() => { navigator.share({ title: 'Play chess with me', url }).catch(() => {}) }}>Share</button>}</div>}
        <p className="meta" role="status">{note || (status === 'opening' ? 'Connecting…' : host ? 'Ready. Waiting for them to join.' : 'Still trying…')}</p>
        <p className="meta">You connect directly to each other, so your friend’s browser can see your internet address.</p>
        <a href={link.play()}>Cancel</a>
      </div>
    )

  const me = sideOf(shared, host)
  const g = shared.game
  const names = { [me]: 'You', [other(me)]: 'Your friend' } as Record<Side, string>
  const connected = status === 'connected'
  const round = shared.round
  const send = (m: Msg) => room.current?.send(m)
  const move = (san: string) => {
    const s = latest.current!
    const next = play(s.game, san, Date.now())
    if (!next) return
    commit({ ...s, game: next })
    send({ t: 'move', round, n: s.game.moves.length, san, left: next.clock?.[me] })
  }
  const turn = turnOf(g)
  return (
    <Table game={g} me={me} names={names} locked={!connected} onMove={move} onFlag={(s) => { if (s === me && connected) { edit((x) => flag(x, me, Date.now())); send({ t: 'flag', round }) } }}>
      <OnlineTitle moves={g.moves} />
      {g.outcome ? <Result game={g} me={me} names={names} /> : (
        <div className={`coach ${connected ? '' : 'bad'}`} role="status">
          <strong>{!connected ? 'Connection lost' : offer.draw === 'theirs' ? 'Your friend offers a draw' : turn === me ? 'Your move' : 'Your friend’s move'}</strong>
          <span>{!connected ? 'Reconnecting. Clocks are paused.' : offer.draw === 'mine' ? 'Draw offered.' : note}</span>
        </div>
      )}
      <div className="row">
        {g.outcome ? <>
          {offer.again === 'mine' ? <button className="btn" disabled>Waiting for your friend</button>
            : <button className="btn primary" disabled={!connected} onClick={() => {
              if (offer.again === 'theirs') { send({ t: 'rematch', round, a: 'accept' }); const n = nextRound(shared); commit({ ...n, game: resume(n.game, Date.now()) }) }
              else { setOffer({ again: 'mine' }); send({ t: 'rematch', round, a: 'offer' }) }
            }}>{offer.again === 'theirs' ? 'Accept rematch' : 'Rematch, swap sides'}</button>}
          <a className="btn" href={link.play()}>New game</a></>
          : offer.draw === 'theirs' ? <>
            <button className="btn primary" onClick={() => { send({ t: 'draw', round, a: 'accept' }); edit((x) => end(x, { reason: 'agreement' }, Date.now())) }}>Accept draw</button>
            <button className="btn" onClick={() => { send({ t: 'draw', round, a: 'decline' }); setOffer({}) }}>Decline</button></>
          : <>
            <button className="btn" disabled={!connected || offer.draw === 'mine'} onClick={() => { setOffer({ draw: 'mine' }); send({ t: 'draw', round, a: 'offer' }) }}>Offer draw</button>
            {sure ? <><button className="btn danger" disabled={!connected} onClick={() => { edit((x) => end(x, { winner: other(me), reason: 'resignation' }, Date.now())); send({ t: 'resign', round }) }}>Yes, resign</button><button className="btn" onClick={() => setSure(false)}>Keep playing</button></> : <button className="btn" onClick={() => setSure(true)}>Resign</button>}</>}
      </div>
      {g.outcome && <Report game={g} />}
    </Table>
  )
}
const OnlineTitle = ({ moves }: { moves: string[] }) => <h1>{useName(moves) ?? 'New game'}</h1>
