const PATHS = {
  book: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 21H20v-3',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  pawn: 'M12 3a3.5 3.5 0 0 0-2.2 6.2H8.5v2h2C10.3 14 9 16 7 18v3h10v-3c-2-2-3.3-4-3.5-6.800h2v-2h-1.300A3.5 3.5 0 0 0 12 3z',
  compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.5 8.500l-2 5-5 2 2-5z',
  quiz: 'M9 9a3 3 0 1 1 4.2 2.800c-.8.4-1.2 1-1.2 2.200M12 17.500v.1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  bars: 'M5 20v-7M12 20V4M19 20v-11',
  first: 'M18 6l-7 6 7 6zM6 6v12', back: 'M15 5l-8 7 8 7', forward: 'M9 5l8 7-8 7', auto: 'M8 5l11 7-11 7z', stop: 'M7 6v12M17 6v12',
  flip: 'M7 4v14M3.5 8L7 4l3.5 4M17 20V6M13.5 16l3.5 4 3.5-4',
  bot: 'M5 9h14v10H5zM12 9V5M9 13.500v1M15 13.500v1M10 5h4', friend: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.500a3.3 3.3 0 0 1 0 6.200M18 14.500c2.3.8 3.5 2.7 3.5 5.5',
  flag: 'M6 21V4h11l-2.5 4L17 12H6', undo: 'M9 7L4 12l5 5M4 12h10a5.5 5.5 0 0 1 0 11h-2', bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.8 10.600c.6.6.8 1.4.8 2.400h6c0-1 .2-1.8.8-2.400A6 6 0 0 0 12 3z', next: 'M5 5l9 7-9 7zM18 5v14', half: 'M8 12h8M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', review: 'M4 18l5-6 4 3 7-9M15 6h5v5', retry: 'M20 12a8 8 0 1 1-2.5-5.800M20 3v5h-5',
  palette: 'M12 3a9 9 0 1 0 0 18c1.500 0 2-1 1.500-2-.7-1.500.2-3 2-3H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10zM7.500 12v.1M9.500 8v.1M14.500 8v.1',
  chat: 'M4 5h16v11H11l-5 4v-4H4zM8.500 9h7M8.500 12h4', close: 'M6 6l12 12M18 6L6 18',
  puzzle: 'M9.500 5.500a2.200 2.200 0 1 1 4.400 0V7H18v4.200h1a2.200 2.200 0 1 1 0 4.400h-1V20H5v-4.400h1.200a2.200 2.200 0 1 0 0-4.400H5V7h4.500z',
  bolt: 'M13 3L5 13.500h6L10.500 21 19 10h-6z', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400',
  device: 'M7 3h10v18H7zM11 18h2', save: 'M12 3v12M7 10.5l5 5 5-5M4 20h16',
}
export type IconName = keyof typeof PATHS
export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
)
/** Buttons for stepping through moves, the same everywhere in the app. */
export function Steps({ onFirst, onBack, onForward, auto, onAuto, canBack, canForward }: {
  onFirst: () => void; onBack: () => void; onForward: () => void; auto?: boolean; onAuto?: () => void; canBack: boolean; canForward: boolean
}) {
  return (
    <div className="steps" role="group" aria-label="Step through the moves">
      <button onClick={onFirst} disabled={!canBack} aria-label="To the start" title="To the start"><Icon name="first" /></button>
      <button onClick={onBack} disabled={!canBack} aria-label="Back" title="Back (left arrow)"><Icon name="back" /></button>
      {onAuto && <button onClick={onAuto} disabled={!canForward && !canBack} aria-pressed={auto} aria-label={auto ? 'Stop' : 'Auto-play'} title={auto ? 'Stop' : 'Auto-play'}><Icon name={auto ? 'stop' : 'auto'} /></button>}
      <button onClick={onForward} disabled={!canForward} aria-label="Forward" title="Forward (right arrow)"><Icon name="forward" /></button>
    </div>
  )
}
