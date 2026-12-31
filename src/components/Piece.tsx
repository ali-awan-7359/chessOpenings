import { Chess } from 'chess.js'
import type { Side } from '../lib/book'

const ROLE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
export const Piece = ({ p, side }: { p: string; side: Side }) => <span className="cg-wrap pc" aria-hidden="true" dangerouslySetInnerHTML={{ __html: `<piece class="${side} ${ROLE[p] ?? p}"></piece>` }} />

export const promotes = (fen: string, from: string, to: string) => new Chess(fen).moves({ verbose: true }).some((m) => m.from === from && m.to === to && m.promotion)
/** Laid over the board when a pawn reaches the end. */
export function Promo({ side, onPick, onCancel }: { side: Side; onPick: (p: string) => void; onCancel: () => void }) {
  return (
    <div className="promo" role="dialog" aria-label="Choose a piece">
      {['q', 'r', 'b', 'n'].map((p) => <button key={p} autoFocus={p === 'q'} aria-label={ROLE[p]} onClick={() => onPick(p)}><Piece p={p} side={side} /></button>)}
      <button className="cancel" onClick={onCancel}>Cancel</button>
    </div>
  )
}
