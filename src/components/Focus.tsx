import { useEffect, useRef, type ReactNode } from 'react'
import { KINDS, type Kind } from '../lib/review'
import { Icon, type IconName } from './Icon'

export interface Tool { icon: IconName; label: string; /** Shown on the button when the label is too long for it. */ short?: string; onClick: () => void; off?: boolean; on?: boolean; strong?: boolean; /** Something new to see. */ count?: number }

/**
 * The screen for anything played on a board. On a phone it fills the display and never scrolls as a page:
 * title, board, what to do next, then buttons under the thumb. On a desktop it is a board beside a panel.
 */
export function Focus({ exit, title, sub, right, stage, tools, children, className = '' }: {
  exit: string; title: ReactNode; sub?: ReactNode; right?: ReactNode; stage: ReactNode; tools?: Tool[]; children: ReactNode; className?: string
}) {
  return (
    <div className={`focus ${className}`}>
      <header className="focus-top">
        <a className="exit" href={exit} aria-label="Leave" title="Leave"><Icon name="back" /></a>
        <div><h1>{title}</h1>{sub && <p className="meta">{sub}</p>}</div>
        {right}
      </header>
      <div className="stage">{stage}</div>
      <div className="side">{children}</div>
      {!!tools?.length && (
        <div className="tools" role="toolbar" aria-label="Actions">
          {tools.map((t) => <button key={t.label} className={t.strong ? 'strong' : ''} onClick={t.onClick} disabled={t.off} aria-pressed={t.on} aria-label={t.count ? `${t.label}, ${t.count} new` : t.label}><Icon name={t.icon} />{!!t.count && <b className="count">{t.count > 9 ? '9+' : t.count}</b>}<span>{t.short ?? t.label}</span></button>)}
        </div>
      )}
    </div>
  )
}

/** The moves as one swipeable row, for phones. */
export function Strip({ moves, ply, onPick, kinds, hideAfter }: { moves: string[]; ply: number; onPick?: (ply: number) => void; kinds?: Kind[]; hideAfter?: number }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    const cell = el?.querySelector<HTMLElement>('[aria-current]')
    if (el) el.scrollLeft = cell ? cell.offsetLeft - el.clientWidth / 2 + cell.clientWidth / 2 : 0
  }, [ply, kinds])
  const shown = hideAfter === undefined ? moves : moves.slice(0, hideAfter)
  return (
    <div className="strip-moves" ref={box} role="group" aria-label="Moves">
      {!shown.length && <span className="meta">No moves yet</span>}
      {shown.map((m, i) => (
        <span key={i}>{i % 2 === 0 && <small>{i / 2 + 1}.</small>}
          <button onClick={() => onPick?.(i + 1)} disabled={!onPick} aria-current={i === ply - 1 || undefined}>{m}{kinds?.[i] && kinds[i] !== 'book' && <Mark kind={kinds[i]} />}</button></span>
      ))}
    </div>
  )
}
export const Mark = ({ kind, big }: { kind: Kind; big?: boolean }) => <i className={`mark${big ? ' big' : ''}`} style={{ background: KINDS[kind].color }} role="img" aria-label={KINDS[kind].label} title={KINDS[kind].label}>{KINDS[kind].mark}</i>

/** Focus a button without the page jumping to it. */
export function Go({ children, onClick, className = 'btn primary', disabled }: { children: ReactNode; onClick: () => void; className?: string; disabled?: boolean }) {
  const el = useRef<HTMLButtonElement>(null)
  useEffect(() => el.current?.focus({ preventScroll: true }), [])
  return <button ref={el} className={className} onClick={onClick} disabled={disabled}>{children}</button>
}
