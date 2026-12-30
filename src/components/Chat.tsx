import { useEffect, useRef, useState } from 'react'
import { CHAT_MAX, type ChatLine } from '../lib/netgame'
import { Icon } from './Icon'

const QUICK = ['Good luck!', 'Nice move', 'Oops', 'Good game']

/** Messages between two friends. On a phone it opens over the board, so the keyboard never covers it. */
export function Chat({ lines, connected, focus, onSend, onClose }: { lines: ChatLine[]; connected: boolean; focus: boolean; onSend: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState('')
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight }, [lines])
  useEffect(() => { if (focus) input.current?.focus({ preventScroll: true }) }, [focus])
  const send = (t: string) => { if (t.trim()) onSend(t) }
  return (
    <section className="chat" aria-label="Chat" onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
      <header><h2>Chat</h2><button className="exit" onClick={onClose} aria-label="Close chat"><Icon name="close" /></button></header>
      <div className="log" ref={log} role="log" aria-label="Messages" tabIndex={0}>
        {!lines.length && <p className="meta">Only the two of you can see this. It is gone when you close the tab.</p>}
        {lines.map((l) => <p key={(l.mine ? 'm' : 't') + l.id} className={l.mine ? 'mine' : ''}><span className="sr">{l.mine ? 'You: ' : 'Friend: '}</span>{l.text}</p>)}
      </div>
      {!connected && <p className="meta">Your friend is offline. Messages will reach them when they are back.</p>}
      <div className="quick">{QUICK.map((q) => <button key={q} type="button" onClick={() => send(q)}>{q}</button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); send(text); setText('') }}>
        <input ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={CHAT_MAX} placeholder="Write a message" aria-label="Message" autoComplete="off" enterKeyHint="send" />
        <button className="btn primary" disabled={!text.trim()}>Send</button>
      </form>
    </section>
  )
}
