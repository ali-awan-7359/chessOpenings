import { useEffect, useRef } from 'react'

/** The move list, drawn as a paper score sheet. `hidden` moves show as blanks to be filled in. */
export function ScoreSheet({ title, moves, ply, onPick, hideAfter }: {
  title: string; moves: string[]; ply: number; onPick?: (ply: number) => void; hideAfter?: number
}) {
  const body = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const box = body.current
    const cell = box?.querySelector<HTMLElement>('.now')
    if (box && cell) box.scrollTop = cell.offsetTop - box.clientHeight / 2
  }, [ply])
  const cell = (i: number) => {
    if (i >= moves.length) return <span className="cell" />
    if (hideAfter !== undefined && i >= hideAfter) return <span className="cell blank" />
    const cls = `cell${i === ply - 1 ? ' now' : ''}`
    return onPick
      ? <button className={cls} onClick={() => onPick(i + 1)} aria-current={i === ply - 1 || undefined}>{moves[i]}</button>
      : <span className={cls}>{moves[i]}</span>
  }
  return (
    <section className="sheet" aria-label="Moves">
      <h2>{title}</h2>
      <div className="sheet-head"><span /><span>White</span><span>Black</span></div>
      <ol ref={body}>
        {Array.from({ length: Math.max(3, Math.ceil(moves.length / 2)) }, (_, r) => (
          <li key={r}><span className="num">{r + 1}</span>{cell(r * 2)}{cell(r * 2 + 1)}</li>
        ))}
      </ol>
    </section>
  )
}
