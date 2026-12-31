import type React from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { families, popular, familyBySlug, numbered, lineAt, expand, slugify, familyName, type Side } from '../lib/book'
import { bookReport, CLOCKS, end, flag, newGame, other, parseGame, pause, play, resume, takeBack, turnOf, type Game } from '../lib/game'
import { bookReply, Engine } from '../lib/engine'
import { BEST, botOf, BOTS, GROUPS, habitMove, LOW, remark, TOP } from '../lib/bots'
import { ExportPgn } from '../components/ExportPgn'
import { known } from '../lib/pgn'
import { history, remember } from '../lib/history'
import { addChat, merge, nextRound, receive, sideOf, type ChatLine, type Msg, type Shared } from '../lib/netgame'
import { newCode, Room, type Status } from '../lib/room'
import { link, navigate } from '../lib/route'
import { sound } from '../lib/sound'
import { Table } from '../components/Table'
import { Icon } from '../components/Icon'
import { Chat } from '../components/Chat'
import { Avatar } from '../components/Avatar'
import { Go, type Tool } from '../components/Focus'
import { GameList } from './Review'
import { MiniBoard, type Arrow } from '../components/Board'

type Mode = 'bot' | 'friend' | 'local'
type Pick = Side | 'random'
interface Prefs { mode: Mode; level: string; side: Pick; opening: string; clock: string }
interface BotGame { id: string; game: Game; me: Side | 'both'; level: string; opening: string; clock: string }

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
    level: botOf(p.level ?? '') ? p.level! : 'beginner',
    side: p.side === 'white' || p.side === 'black' ? p.side : 'random',
    opening: p.opening && familyBySlug.has(p.opening) ? p.opening : '',
    clock: CLOCKS.some(([k]) => k === p.clock) ? p.clock! : 'none',
  }
}
function loadSaved(): BotGame | null {
  const s = load(SAVED) as BotGame | null
  const game = s && parseGame(s.game)
  if (!s || !game || !['white', 'black', 'both'].includes(s.me) || !botOf(s.level)) return null
  return { ...s, id: typeof s.id === 'string' ? s.id : newCode(), game: pause(game.clock ? { ...game, clock: { ...game.clock, at: undefined } } : game, 0) }
}

export function Play({ code, computer, opening, side }: { code?: string; computer?: boolean; opening?: string; side?: Side }) {
  const [saved] = useState(() => (computer ? loadSaved() : null))
  if (code) return <Online key={code} code={code} />
  if (saved) return <Solo initial={{ ...saved, game: resume(saved.game, Date.now()) }} />
  return <Setup opening={opening} side={side} />
}

function Setup({ opening, side }: { opening?: string; side?: Side }) {
  const [p, setP] = useState<Prefs>(() => { const d = loadPrefs(); return { ...d, opening: opening && familyBySlug.has(opening) ? opening : d.opening, side: side ?? d.side } })
  const [saved] = useState(() => { const g = loadSaved(); return g?.game.outcome ? null : g })
  const [past] = useState(() => history().slice(0, 5))
  const bot = botOf(p.level)!
  const engine = bot.face === 'fish'
  const tier = bot.rating < 800 ? GROUPS[0] : bot.rating < 1400 ? GROUPS[1] : bot.rating < 2000 ? GROUPS[2] : GROUPS[3]
  const set = (patch: Partial<Prefs>) => setP({ ...p, ...patch })
  const chosen = familyBySlug.get(p.opening)

  const start = () => {
    save(PREFS, p)
    if (p.mode !== 'friend') {
      const g: BotGame = { id: newCode(), game: newGame(p.opening, p.clock), me: p.mode === 'local' ? 'both' : toss(p.side), level: p.level, opening: p.opening, clock: p.clock }
      save(SAVED, g)
      navigate(link.table)
      return
    }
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
        {saved && <div className="resume"><span>{saved.me === 'both' ? 'Same-device game' : `Game against ${botOf(saved.level)!.name}`}, move {Math.floor(saved.game.moves.length / 2) + 1}</span><a className="btn primary" href={link.table}>Continue</a></div>}
        <div className="modes" role="group" aria-label="Opponent">
          {([['bot', 'bot', 'Computer', `${BOTS.length} bots to beat`], ['friend', 'friend', 'A friend', 'Send them a link'], ['local', 'device', 'Same device', 'Take turns here']] as const).map(([m, icon, t, d]) => (
            <button key={m} aria-pressed={p.mode === m} onClick={() => set({ mode: m })}><Icon name={icon} /><b>{t}</b><small>{d}</small></button>
          ))}
        </div>
        {p.mode === 'bot' && (
          <section className="bots" aria-label="Choose a bot">
            <div className="bot-now"><Avatar bot={bot} size={84} /><div><h2>{bot.name} <span className="rating">{bot.rating}</span></h2>
              <p className="tier"><span className="pips" aria-hidden="true">{GROUPS.map((g, i) => <i key={g} className={i <= GROUPS.indexOf(tier) ? 'on' : ''} />)}</span>{tier}</p><p>{bot.about}</p></div></div>
            {engine && <label className="strength">Strength <b>{bot.rating >= TOP ? 'Full' : bot.rating}</b>
              <input type="range" min={LOW} max={TOP} step={100} value={bot.rating} onChange={(e) => { const n = Number(e.target.value); set({ level: n >= TOP ? 'full' : `e${n}` }) }} /></label>}
            {GROUPS.map((group) => (
              <div key={group} role="group" aria-label={group}><h3>{group}</h3>
                <div className="bot-row">{BOTS.filter((b) => b.group === group).map((b) => <button key={b.id} aria-label={b.name} aria-description={`Rated about ${b.rating}`} aria-pressed={b.id === p.level || (engine && b.id === 'full')} onClick={() => set({ level: b.id })}><Avatar bot={b} size={56} /><b>{b.name}</b><small>{b.rating}</small></button>)}</div></div>
            ))}
            <p className="meta">Ratings are estimates on chess.com’s rapid scale. Pick Stockfish to choose an exact strength.</p>
          </section>
        )}
        {p.mode !== 'local' && seg<Pick>('You play', p.side, [['white', 'White'], ['random', 'Random'], ['black', 'Black']], (v) => set({ side: v }))}
        {seg('Clock', p.clock, CLOCKS.map(([k, n]) => [k, n]), (v) => set({ clock: v }))}
        <fieldset><legend><label htmlFor="opening">Start from</label></legend>
          <select id="opening" value={p.opening} onChange={(e) => set({ opening: e.target.value })}>
            <option value="">Move one</option>
            <optgroup label="Popular">{popular.map((f) => <option key={f.slug} value={f.slug}>{f.name}</option>)}</optgroup>
            <optgroup label="All openings">{[...families].sort((a, b) => a.name.localeCompare(b.name)).filter((f) => !popular.includes(f)).map((f) => <option key={f.slug} value={f.slug}>{f.name}</option>)}</optgroup>
          </select>
        </fieldset>
        <button className="btn primary big" onClick={start}>{p.mode === 'friend' ? 'Create a game link' : p.mode === 'bot' ? `Play ${bot.name}` : 'Start game'}</button>
        {past.length > 0 && <section><div className="head"><h2>Your last games</h2><a href={link.review()}>All games</a></div><GameList games={past} /></section>}
        <p className="meta">Played somewhere else? <a href={link.review()}>Review any game from its PGN</a>.</p>
      </div>
      <div className="setup-board"><MiniBoard fen={chosen?.root.epd ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'} side={p.side === 'black' ? 'black' : 'white'} /><p className="meta">{chosen ? `${chosen.name}: ${numbered(chosen.root.moves)}` : 'The starting position'}</p></div>
    </div>
  )
}

/** The opening's name, following the game as it goes. */
function useName(moves: string[]) {
  return useMemo(() => { const s = expand(moves); for (let i = Math.min(s.length, 40); i > 0; i--) { const l = lineAt(s[i - 1].fen); if (l) return l.name } }, [moves])
}

/** What happened, and what to do next: shown over the lower part of the screen on a phone. */
function Ending({ game, me, names, says, children }: { game: Game; me: Side | 'both'; names: Record<Side, string>; says?: string; children: React.ReactNode }) {
  const o = game.outcome!
  const r = useMemo(() => bookReport(game.moves), [game.moves])
  const tone = me === 'both' || !o.winner ? '' : o.winner === me ? 'good' : 'bad'
  const text = !o.winner ? 'Draw' : me === 'both' ? `${names[o.winner]} wins` : o.winner === me ? 'You won' : 'You lost'
  const next = game.moves[r.known]
  const slug = r.name && slugify(familyName(r.name))
  return (
    <section className={`ending ${tone}`} role="status">
      <h2>{text} <small>by {o.reason}</small></h2>
      {says && <p>“{says}”</p>}
      {game.moves.length > 1 && <div className="row even"><a className="btn primary" href={link.review(game.moves, { me: me === 'both' ? undefined : me, ...names })}>Review this game</a><ExportPgn game={() => known(game.moves, names, o)}>Export PGN</ExportPgn></div>}
      <div className="row even">{children}</div>
      <p className="meta">{r.name ? `${r.name}. ` : ''}{next && r.known ? `${numbered([...game.moves.slice(0, r.known), next], r.known)} left the book.${r.options.length ? ` Known moves there: ${r.options.join(', ')}.` : ''}` : ''} {slug && familyBySlug.has(slug) && <a href={link.train('f:' + slug)}>Practise this opening</a>}</p>
    </section>
  )
}
/** Asks before giving up a game. */
const Sure = ({ onYes, onNo, off }: { onYes: () => void; onNo: () => void; off?: boolean }) => (
  <div className="row even"><button className="btn danger" disabled={off} onClick={onYes}>Yes, resign</button><Go className="btn" onClick={onNo}>Keep playing</Go></div>
)

function Solo({ initial }: { initial: BotGame }) {
  const [id, setId] = useState(initial.id)
  const [g, setG] = useState(initial.game)
  const [me, setMe] = useState(initial.me)
  const [error, setError] = useState('')
  const [arrows, setArrows] = useState<Arrow[]>([])
  const [hinting, setHinting] = useState(false)
  const [tried, setTried] = useState(0)
  const [sure, setSure] = useState(false)
  const engine = useRef<Engine>(null)
  const bot = botOf(initial.level)!
  const its = me === 'both' ? undefined : other(me)
  const thinking = !!its && !g.outcome && turnOf(g) === its
  const name = useName(g.moves)
  const names = useMemo(() => ({ white: me === 'both' ? 'White' : me === 'white' ? 'You' : bot.name, black: me === 'both' ? 'Black' : me === 'black' ? 'You' : bot.name }), [me, bot])
  const says = its && (g.outcome ? (g.outcome.winner === its ? bot.say.win : g.outcome.winner ? bot.say.lose : undefined) : remark(bot, g.moves, g.start, its))

  useEffect(() => () => { engine.current?.close(); engine.current = null }, [])
  useEffect(() => { save(SAVED, { ...initial, id, me, game: g }) }, [g, me, id, initial])
  const over = !!g.outcome
  const first = useRef(over)
  useEffect(() => {
    if (!over || first.current) { first.current = false; return }
    sound.done()
  }, [over])
  useEffect(() => { if (g.outcome && g.moves.length > g.start) remember({ id, moves: g.moves.join(' '), me, ...names, outcome: g.outcome, date: Date.now(), ...(me !== 'both' && { rating: bot.rating }) }) }, [g, id, me, names, bot])

  const make = useCallback((san: string, theirs = false) => { sound.move(san, theirs); setArrows([]); setG((x) => play(x, san, Date.now()) ?? x) }, [])
  useEffect(() => {
    if (!thinking || !its) return
    let live = true
    const began = Date.now()
    const answer = (san: string) => setTimeout(() => { if (live) make(san, true) }, Math.max(0, 500 - (Date.now() - began)))
    const quick = habitMove(bot, g.moves) ?? bookReply(g.moves, initial.opening || (bot.favourite?.[its] ?? ''), Math.random, Math.max(bot.book, initial.opening && bot.book ? 10 : 0))
    if (quick) answer(quick)
    else (engine.current ??= new Engine()).search(g.moves, bot.level).then((uci) => {
      if (live && uci) answer(toSan(expand(g.moves).at(-1)?.fen, uci))
    }).catch(() => { if (live) setError('The computer did not load. Check your connection.') })
    return () => { live = false }
  }, [thinking, its, g.moves, bot, make, tried, initial.opening])

  const hint = async () => {
    setHinting(true)
    try {
      const at = g.moves
      const uci = await (engine.current ??= new Engine()).search(at, BEST)
      if (uci) setG((x) => { if (x.moves === at) setArrows([{ from: uci.slice(0, 2), to: uci.slice(2, 4) }]); return x })
    } catch { setError('The hint did not load. Check your connection.') }
    setHinting(false)
  }
  const again = () => { if (me !== 'both') setMe(other(me)); setId(newCode()); setArrows([]); setSure(false); setG(resume(newGame(initial.opening, initial.clock), Date.now())) }
  const canUndo = !over && (me === 'both' ? g.moves.length > g.start : takeBack(g, me, 0) !== g)
  const undo = () => { setArrows([]); setG((x) => (me === 'both' ? { ...x, moves: x.moves.slice(0, -1) } : takeBack(x, me, Date.now()))) }
  const tools: Tool[] = over ? [] : [
    { icon: 'flag', label: 'Resign', onClick: () => setSure(!sure), on: sure },
    { icon: 'undo', label: 'Take back', onClick: undo, off: !canUndo },
    ...(me === 'both' ? [] : [{ icon: 'bulb' as const, label: 'Hint', onClick: hint, off: thinking || hinting }]),
  ]
  return (
    <Table game={g} me={me} names={names} arrows={arrows} onMove={(san) => { setSure(false); make(san) }} onFlag={(s) => setG((x) => flag(x, s, Date.now()))}
      title={name ?? 'New game'} exit={link.play()} tools={tools} faces={its ? { [its]: <Avatar bot={bot} size={32} /> } : undefined} notes={its ? { [its]: String(bot.rating) } : undefined}>
      {over ? <Ending game={g} me={me} names={names} says={says}><button className="btn" onClick={again}>{me === 'both' ? 'Play again' : 'Rematch'}</button><a className="btn" href={link.play()}>New game</a></Ending>
        : sure ? <Sure onNo={() => setSure(false)} onYes={() => setG((x) => end(x, { winner: other(me === 'both' ? turnOf(x) : me), reason: 'resignation' }, Date.now()))} />
        : <div className={`coach ${error ? 'bad' : ''}`} role="status">
          {its && !error && <Avatar bot={bot} size={40} />}
          <div><strong>{error || (hinting ? 'Looking for a hint' : thinking ? <>Thinking<i className="dots" /></> : me === 'both' ? `${names[turnOf(g)]} to move` : 'Your move')}</strong>{says && !error && <span>{says}</span>}</div>
          {error && <button className="btn" onClick={() => { setError(''); setTried(tried + 1) }}>Try again</button>}
        </div>}
    </Table>
  )
}

const toSan = (fen: string | undefined, uci: string) => {
  const c = new Chess(fen)
  return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
}

/** Send time left, never a time of day: two devices' clocks can disagree. */
const snapshot = (s: Shared): Msg => ({ t: 'sync', shared: { ...s, game: pause(s.game, Date.now()) } })

interface Seat { host: boolean; me: string; guest?: string; shared?: Shared; chat?: ChatLine[] }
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
  const [chat, setChat] = useState<ChatLine[]>(seat.current.chat ?? [])
  // Beside the board there is room to keep it open; on a phone it waits behind its button.
  const [talking, setTalking] = useState<'' | 'open' | 'typing'>(() => (matchMedia('(min-width: 901px) and (min-height: 561px)').matches ? 'open' : ''))
  const [unread, setUnread] = useState(0)
  const open = useRef(talking)
  open.current = talking
  const talk = useCallback((lines: ChatLine[]) => { seat.current = { ...seat.current!, chat: lines }; save(key, seat.current, 'session'); setChat(lines) }, [key])

  // The ref is the truth; messages can arrive between renders.
  const commit = useCallback((s: Shared) => {
    const before = latest.current
    if (before && s.round !== before.round) { setOffer({}); setSure(false); setNote('') }
    if (before && s.game.moves.length > before.game.moves.length) { sound.move(s.game.moves.at(-1), true); setOffer((o) => ({ ...o, draw: undefined })); setNote('') }
    if (s.game.outcome && !before?.game.outcome) {
      sound.done()
      const mine = sideOf(s, seat.current!.host)
      if (s.game.moves.length > s.game.start) remember({ id: `${code}-${s.round}`, moves: s.game.moves.join(' '), me: mine, white: mine === 'white' ? 'You' : 'Friend', black: mine === 'black' ? 'You' : 'Friend', outcome: s.game.outcome, date: Date.now() })
    }
    latest.current = s
    setShared(s)
    seat.current = { ...seat.current!, shared: s }
    save(key, seat.current, 'session')
  }, [key, code])
  const edit = useCallback((fn: (g: Game) => Game) => { const s = latest.current; if (s) commit({ ...s, game: fn(s.game) }) }, [commit])

  useEffect(() => {
    save(key, seat.current, 'session')
    const onMessage = (m: Msg) => {
      const s = latest.current
      if (m.t === 'sync') { const next = merge(s, m.shared, Date.now()); if (next !== s || !s) commit({ ...next, game: resume(next.game, Date.now()) }); return }
      if (m.t === 'chat') {
        const was = seat.current!.chat ?? [], now = addChat(was, m.text, false, m.id)
        if (now === was) return
        talk(now)
        if (!open.current) { setUnread((n) => n + 1); setNote(`“${now.at(-1)!.text}”`) }
        return
      }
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
      onMessage, onOpen: () => { const s = latest.current; if (s) { commit({ ...s, game: resume(s.game, Date.now()) }); r.send(snapshot(latest.current!)) }
        // Anything written while the link was down goes out now; what already arrived is ignored.
        for (const l of (seat.current!.chat ?? []).filter((l) => l.mine).slice(-50)) r.send({ t: 'chat', id: l.id, text: l.text }) },
      onStatus: (st) => { setStatus(st); if (st === 'lost') edit((g) => pause(g, Date.now())) },
    })
    room.current = r
    return () => { r.close(); room.current = null }
  }, [code, host, key, commit, edit, talk])
  const offers = useRef(offer)
  offers.current = offer

  const url = typeof location === 'undefined' ? '' : location.origin + link.room(code)
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { setNote('Copying is blocked here. Select the link and copy it yourself.') } }

  if (status === 'unsupported' || status === 'full')
    return <div className="notice"><h1>{status === 'full' ? 'This game is full' : 'Not available in this browser'}</h1><p>{status === 'full' ? 'Two people are already playing here. Start your own game and send them the link.' : 'Playing a friend needs a newer browser. Try a current version of Chrome, Firefox or Safari.'}</p><div className="row"><a className="btn primary" href={link.play()}>Start a new game</a></div></div>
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
  const names = { [me]: 'You', [other(me)]: 'Friend' } as Record<Side, string>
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
  const chatTool: Tool = { icon: 'chat', label: 'Chat', onClick: () => { setUnread(0); setTalking(talking ? '' : 'typing') }, on: !!talking, count: unread }
  const tools: Tool[] = g.outcome ? [chatTool] : [
    { icon: 'flag', label: 'Resign', onClick: () => setSure(!sure), on: sure },
    { icon: 'half', label: 'Offer draw', onClick: () => { setOffer({ draw: 'mine' }); send({ t: 'draw', round, a: 'offer' }) }, off: !connected || !!offer.draw },
    chatTool,
  ]
  const rematch = () => {
    if (offer.again === 'theirs') { send({ t: 'rematch', round, a: 'accept' }); const n = nextRound(shared); commit({ ...n, game: resume(n.game, Date.now()) }) }
    else { setOffer({ again: 'mine' }); send({ t: 'rematch', round, a: 'offer' }) }
  }
  return (
    <OnlineTable game={g} me={me} names={names} locked={!connected} onMove={move} tools={tools}
      onFlag={(s) => { if (s === me && connected) { edit((x) => flag(x, me, Date.now())); send({ t: 'flag', round }) } }}>
      {g.outcome ? <Ending game={g} me={me} names={names}>
        <button className="btn" disabled={!connected || offer.again === 'mine'} onClick={rematch}>{offer.again === 'mine' ? 'Waiting…' : offer.again === 'theirs' ? 'Accept rematch' : 'Rematch'}</button><a className="btn" href={link.play()}>New game</a></Ending>
        : sure ? <Sure off={!connected} onNo={() => setSure(false)} onYes={() => { edit((x) => end(x, { winner: other(me), reason: 'resignation' }, Date.now())); send({ t: 'resign', round }) }} />
        : offer.draw === 'theirs' ? <div className="coach"><div><strong>Your friend offers a draw</strong></div>
          <button className="btn primary" onClick={() => { send({ t: 'draw', round, a: 'accept' }); edit((x) => end(x, { reason: 'agreement' }, Date.now())) }}>Accept</button>
          <button className="btn" onClick={() => { send({ t: 'draw', round, a: 'decline' }); setOffer({}) }}>Decline</button></div>
        : <div className={`coach ${connected ? '' : 'bad'}`} role="status"><div>
          <strong>{!connected ? 'Connection lost' : turnOf(g) === me ? 'Your move' : 'Your friend’s move'}</strong>
          <span>{!connected ? 'Reconnecting. Clocks are paused.' : offer.draw === 'mine' ? 'Draw offered.' : note}</span></div></div>}
      {talking && <Chat lines={chat} connected={connected} focus={talking === 'typing'} onClose={() => setTalking('')}
        onSend={(text) => { const l = addChat(seat.current!.chat ?? [], text, true); const last = l.at(-1); talk(l); if (last) send({ t: 'chat', id: last.id, text: last.text }) }} />}
    </OnlineTable>
  )
}
function OnlineTable(p: Omit<React.ComponentProps<typeof Table>, 'title' | 'exit'>) {
  return <Table {...p} title={useName(p.game.moves) ?? 'New game'} exit={link.play()} />
}
