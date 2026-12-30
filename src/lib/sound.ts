import { getState } from './store'

let ctx: AudioContext | undefined
function knock(freq: number, len: number, gain: number, delay = 0, type: OscillatorType = 'triangle') {
  if (!getState().settings.sound) return
  // Browsers block sound until the first click or key press.
  if (!ctx && navigator.userActivation && !navigator.userActivation.hasBeenActive) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    const t = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const amp = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, t + len)
    amp.gain.setValueAtTime(gain, t)
    amp.gain.exponentialRampToValueAtTime(0.001, t + len)
    osc.connect(amp).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + len)
  } catch { /* no audio device */ }
}
export const sound = {
  move: (san = '') => { knock(san.includes('x') ? 340 : 240, 0.07, 0.35); if (san.includes('x')) knock(180, 0.09, 0.3, 0.03) },
  wrong: () => knock(130, 0.2, 0.25, 0, 'square'),
  done: () => [523, 659, 784].forEach((f, i) => knock(f, 0.25, 0.14, i * 0.09, 'sine')),
}
