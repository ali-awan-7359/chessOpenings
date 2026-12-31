import { useEffect, useRef, useState, type ReactNode } from 'react'
import { download, fileName, toPgn, type Score } from '../lib/pgn'

/** A button that shows a game as PGN, to copy or download. The game is only worked out when asked for. */
export function ExportPgn({ game, className = 'btn', label, children }: { game: () => Score; className?: string; label?: string; children: ReactNode }) {
  const [open, setOpen] = useState<Score>()
  return <>
    <button type="button" className={className} aria-label={label} title={label} aria-haspopup="dialog" onClick={() => setOpen(game())}>{children}</button>
    {open && <Sheet game={open} onClose={() => setOpen(undefined)} />}
  </>
}

function Sheet({ game, onClose }: { game: Score; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null), text = useRef<HTMLTextAreaElement>(null)
  const [pgn] = useState(() => toPgn(game))
  const [said, setSaid] = useState('')
  useEffect(() => { box.current!.showModal() }, [])
  const copy = async () => {
    try { await navigator.clipboard.writeText(pgn); setSaid('Copied. Paste it into chess.com, Lichess or any chess program.') }
    catch { text.current!.select(); setSaid('Copying is blocked here. The text is selected, so copy it yourself.') }
  }
  return (
    <dialog ref={box} className="pgn" aria-label="Export PGN" onClose={onClose} onKeyDown={(e) => e.stopPropagation()} onClick={(e) => { if (e.target === box.current) box.current!.close() }}>
      <div>
        <h2>{game.white} – {game.black}</h2>
        <textarea ref={text} readOnly rows={12} aria-label="PGN" value={pgn} />
        <div className="row even"><button className="btn primary" onClick={copy}>Copy PGN</button><button className="btn" onClick={() => { download(fileName(game), pgn); setSaid('Downloaded.') }}>Download</button></div>
        <p className="meta" role="status">{said}</p>
        <button className="btn" onClick={() => box.current!.close()}>Close</button>
      </div>
    </dialog>
  )
}
