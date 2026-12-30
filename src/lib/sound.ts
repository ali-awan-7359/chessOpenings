import { getState } from './store'

const NAMES = ['move', 'reply', 'capture', 'castle', 'check', 'promote', 'end', 'wrong'] as const
type Name = (typeof NAMES)[number]
let ctx: AudioContext | undefined
let loading: Promise<Map<Name, AudioBuffer>> | undefined

/** Recordings of real pieces, from public/sounds. Fetched once, at the first click or key. */
function load(ctx: AudioContext) {
  return (loading ??= Promise.all(NAMES.map(async (n) => {
    const r = await fetch(`/sounds/${n}.wav`)
    return [n, await ctx.decodeAudioData(await r.arrayBuffer())] as const
  })).then((l) => new Map(l)).catch((e) => { loading = undefined; throw e }))
}
/** Browsers block sound until the first click or key press. */
function audio() {
  if (!getState().settings.sound || (!ctx && navigator.userActivation && !navigator.userActivation.hasBeenActive)) return
  ctx ??= new AudioContext({ latencyHint: 'interactive' })
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}
if (typeof window !== 'undefined') for (const e of ['pointerup', 'keydown'])
  addEventListener(e, () => { try { const a = audio(); if (a) load(a).catch(() => {}) } catch { /* no audio device */ } }, { once: true, passive: true })

function play(name: Name) {
  try {
    const a = audio()
    if (!a) return
    const asked = performance.now()
    load(a).then((all) => {
      // A knock that arrives long after its move is worse than none.
      if (performance.now() - asked > 400) return
      const s = a.createBufferSource()
      s.buffer = all.get(name)!
      // No two knocks on a real board are quite the same.
      s.playbackRate.value = name === 'end' || name === 'promote' ? 1 : 0.97 + Math.random() * 0.06
      s.connect(a.destination)
      s.start()
    }).catch(() => {})
  } catch { /* no audio device */ }
}
/** Which sound a move makes. */
export const soundOf = (san: string, theirs = false): Name =>
  /[+#]$/.test(san) ? 'check' : san.includes('=') ? 'promote' : san.startsWith('O') ? 'castle' : san.includes('x') ? 'capture' : theirs ? 'reply' : 'move'

export const sound = {
  move: (san = '', theirs = false) => play(soundOf(san, theirs)),
  wrong: () => play('wrong'),
  done: () => play('end'),
}
