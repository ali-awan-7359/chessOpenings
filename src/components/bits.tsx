import type { Side } from '../lib/book'
import { INTERVALS, MASTERED } from '../lib/store'

export function SideToggle({ side, onChange }: { side: Side; onChange: (s: Side) => void }) {
  return (
    <div className="seg" role="group" aria-label="Play as">
      {(['white', 'black'] as const).map((s) => (
        <button key={s} aria-pressed={side === s} onClick={() => onChange(s)}><i className={`dot ${s}`} />{s === 'white' ? 'White' : 'Black'}</button>
      ))}
    </div>
  )
}
export function Pips({ box }: { box: number }) {
  const label = box === 0 ? 'New' : box >= MASTERED ? 'Mastered' : `Level ${box}`
  return <span className="pips" role="img" aria-label={label} title={label}>{INTERVALS.slice(1, MASTERED + 1).map((_, i) => <i key={i} className={i < box ? 'on' : ''} />)}</span>
}
export const Meter = ({ value, total }: { value: number; total: number }) => (
  <span className="meter"><i className={value ? 'some' : ''} style={{ width: `${total ? (100 * value) / total : 0}%` }} /></span>
)
