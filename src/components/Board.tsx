import { useLayoutEffect, useRef } from 'react'
import { Chessground } from '@lichess-org/chessground'
import type { Api } from '@lichess-org/chessground/api'
import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import type { Side } from '../lib/book'

export type Arrow = { from: string; to?: string; color?: string }
interface Props {
  fen: string
  side: Side
  dests?: Map<string, string[]>
  last?: { from: string; to: string }
  check?: boolean
  arrows?: Arrow[]
  /** Change this to force the board back to `fen`, e.g. after a rejected move. */
  rev?: number
  onMove?: (from: string, to: string) => void
  /** Let this side line up its next move while the other side is to play. */
  premove?: Side
}

/** At build time there is no DOM to drive, so the page gets a static diagram. */
export function Board(props: Props) {
  return typeof window === 'undefined' ? <MiniBoard fen={props.fen} side={props.side} /> : <LiveBoard {...props} />
}

function LiveBoard({ fen, side, dests, last, check, arrows, rev, onMove, premove }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const api = useRef<Api>(null)
  const handler = useRef(onMove)
  useLayoutEffect(() => { handler.current = onMove })

  useLayoutEffect(() => {
    const cg = Chessground(el.current!, {
      animation: { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200 },
      draggable: { showGhost: true },
      premovable: { enabled: false },
      // Orange reads on every board colour; the default green vanishes on the green one.
      drawable: { brushes: { green: { key: 'g', color: '#e0410f', opacity: 1, lineWidth: 11 } } as never },
      movable: { free: false, events: { after: (from, to) => handler.current?.(from, to) } },
    })
    api.current = cg
    // The observer also fires once at the start, when there is nothing to redraw.
    let width = el.current!.clientWidth
    const ro = new ResizeObserver(() => {
      if (el.current?.clientWidth === width) return
      width = el.current!.clientWidth
      cg.redrawAll()
    })
    ro.observe(el.current!)
    return () => { ro.disconnect(); cg.destroy(); api.current = null }
  }, [])

  useLayoutEffect(() => {
    const turn: Side = fen.split(' ')[1] === 'b' ? 'black' : 'white'
    api.current?.set({
      fen, orientation: side, turnColor: turn, check: !!check,
      lastMove: last ? [last.from as Key, last.to as Key] : undefined,
      movable: { color: dests ? turn : premove, dests: (dests ?? new Map()) as Map<Key, Key[]> },
      premovable: { enabled: !!premove },
    })
    if (dests) api.current?.playPremove()
    else if (!premove) { api.current?.cancelPremove(); api.current?.cancelMove() }
  }, [fen, side, dests, last, check, rev, premove])

  useLayoutEffect(() => {
    api.current?.setAutoShapes((arrows ?? []).map((a): DrawShape => ({ orig: a.from as Key, dest: a.to as Key | undefined, brush: a.color ?? 'green' })))
  }, [arrows, fen, side])

  return <div className="board" ref={el} />
}

const ROLE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
/** A static diagram. Much lighter than a live board, so a page can hold dozens. */
export function MiniBoard({ fen, side }: { fen: string; side: Side }) {
  let html = ''
  fen.split(' ')[0].split('/').forEach((row, y) => {
    let x = 0
    for (const c of row) {
      if (/\d/.test(c)) { x += Number(c); continue }
      const [cx, cy] = side === 'white' ? [x, y] : [7 - x, 7 - y]
      if (ROLE[c.toLowerCase()]) html += `<piece class="${c === c.toLowerCase() ? 'black' : 'white'} ${ROLE[c.toLowerCase()]}" style="left:${cx * 12.5}%;top:${cy * 12.5}%"></piece>`
      x++
    }
  })
  return <div className="mini cg-wrap" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />
}
