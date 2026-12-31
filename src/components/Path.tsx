import { useEffect, useRef, useState } from 'react'
import { LANDS, type Climb } from '../lib/puzzle'
import type { World } from '../lib/world'

/** The 3D path. It loads on its own, after the page, and the page works without it. */
export function Path({ climb, big = false }: { climb: Climb; big?: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const world = useRef<World>(null)
  const at = useRef(climb.at)
  const [state, setState] = useState<'loading' | 'ready' | 'none'>('loading')
  const [away, setAway] = useState(false)
  at.current = climb.at
  useEffect(() => {
    let gone = false
    import('../lib/world').then(async ({ World, loadAssets }) => {
      const art = await loadAssets()
      if (gone) return
      world.current = new World(host.current!, art, { at: at.current, big, onAway: setAway })
      await world.current.ready
      if (!gone) setState('ready')
    }).catch(() => { if (!gone) setState('none') })
    return () => { gone = true; world.current?.dispose(); world.current = null }
  }, [big])
  useEffect(() => world.current?.travel(climb.at), [climb.at])
  if (state === 'none') return big ? <p className="note">Your browser could not draw the 3D path. Your progress still counts.</p> : null
  return (
    <div className={`path3d${big ? ' big' : ''}`} data-state={state}>
      <div className="scene" ref={host} role="img" aria-label={`Your ${LANDS[climb.land].piece} on level ${climb.level}, in ${LANDS[climb.land].name}`} />
      {big && <div className="lands" role="group" aria-label="Look around">
        {LANDS.map((l, i) => <button key={l.piece} aria-label={l.name} title={l.name} className={i < climb.land ? 'done' : i === climb.land ? 'here' : ''} onClick={() => world.current?.look(i === climb.land ? undefined : i)}><span className="cg-wrap pc" aria-hidden="true" dangerouslySetInnerHTML={{ __html: `<piece class="white ${l.piece}"></piece>` }} /></button>)}
      </div>}
      {big && away && <button className="btn back-to" onClick={() => world.current?.look()}>Back to my piece</button>}
    </div>
  )
}
export function Level({ climb }: { climb: Climb }) {
  return (
    <div className="level-row">
      <b>{climb.top ? 'Throne reached' : `Level ${climb.level}`}</b><span>{LANDS[climb.land].name}</span>
      {!climb.top && <small>{climb.into} / {climb.need}</small>}
      <span className="meter"><i className={climb.into ? 'some' : ''} style={{ width: `${(100 * climb.into) / climb.need}%` }} /></span>
    </div>
  )
}
