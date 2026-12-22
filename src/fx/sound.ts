// Sounds: a soft two-note ding when a card is done, a short pop for the picker bubble, and an alarm when a timer runs out.
// Browsers only allow audio after a tap, so unlockAudio() runs on every pointerdown.
import { S } from '../core/state'

let actx: AudioContext | null = null
type WinAudio = typeof window & { webkitAudioContext?: typeof AudioContext }
const ctx = () => {
  actx = actx || new (window.AudioContext || (window as WinAudio).webkitAudioContext!)()
  actx.resume()
  return actx
}

export function unlockAudio() {
  try {
    ctx()
  } catch (e) {
    /* no audio */
  }
}

export function ding(soft?: boolean) {
  try {
    const a = ctx(),
      t = a.currentTime
    ;[
      [1318.5, 0],
      [1975.5, 0.09],
    ].forEach(([f, o]) => {
      const g = a.createGain(),
        os = a.createOscillator()
      os.type = 'sine'
      os.frequency.value = f
      g.gain.setValueAtTime(0.0001, t + o)
      g.gain.exponentialRampToValueAtTime(soft ? 0.12 : 0.22, t + o + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, t + o + 0.6)
      os.connect(g).connect(a.destination)
      os.start(t + o)
      os.stop(t + o + 0.62)
    })
  } catch (e) {
    /* no audio */
  }
}

/** Short, crisp pop when the new-leaf speech bubble opens. */
export function pop() {
  try {
    const a = ctx(),
      t = a.currentTime,
      g = a.createGain(),
      os = a.createOscillator()
    os.type = 'triangle'
    os.frequency.setValueAtTime(340, t)
    os.frequency.exponentialRampToValueAtTime(720, t + 0.055)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.11, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075)
    os.connect(g).connect(a.destination)
    os.start(t)
    os.stop(t + 0.08)
  } catch (e) {
    /* no audio */
  }
}

/** Short crisp metallic snip when deleting a break node on the spine. */
export function snip() {
  try {
    const a = ctx(),
      t = a.currentTime,
      g = a.createGain(),
      os = a.createOscillator()
    os.type = 'sawtooth'
    os.frequency.setValueAtTime(1600, t)
    os.frequency.exponentialRampToValueAtTime(420, t + 0.045)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05)
    os.connect(g).connect(a.destination)
    os.start(t)
    os.stop(t + 0.055)
  } catch (e) {
    /* no audio */
  }
}

/** Soft two-note chime when 1 minute remains on a timer or rest. */
export function warnChime() {
  try {
    const a = ctx(),
      t = a.currentTime
    ;[
      [784, 0],
      [1046.5, 0.11],
    ].forEach(([f, o]) => {
      const g = a.createGain(),
        os = a.createOscillator()
      os.type = 'sine'
      os.frequency.value = f
      g.gain.setValueAtTime(0.0001, t + o)
      g.gain.exponentialRampToValueAtTime(0.14, t + o + 0.015)
      g.gain.exponentialRampToValueAtTime(0.0001, t + o + 0.42)
      os.connect(g).connect(a.destination)
      os.start(t + o)
      os.stop(t + o + 0.44)
    })
  } catch (e) {
    /* no audio */
  }
}

/** Timer alarm: `times` rounds of three rising notes, plus a vibration. */
export function beep(times?: number) {
  try {
    const a = ctx()
    a.resume().catch(() => {})
    const t = a.currentTime
    for (let r = 0; r < (times || 3); r++)
      [0, 0.18, 0.36].forEach((o, j) => {
        const at = t + r * 1.1 + o,
          g = a.createGain(),
          os = a.createOscillator()
        os.type = 'triangle'
        os.frequency.value = [988, 1319, 1568][j]
        g.gain.setValueAtTime(0.0001, at)
        g.gain.exponentialRampToValueAtTime(0.35, at + 0.02)
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.35)
        os.connect(g).connect(a.destination)
        os.start(at)
        os.stop(at + 0.37)
      })
  } catch (e) {
    /* no audio */
  }
  try {
    navigator.vibrate && navigator.vibrate([300, 120, 300, 120, 300])
  } catch (e) {
    /* no vibration */
  }
}

/** Crisp chip-style rising arpeggio for onboarding/mascot step transitions; quiet in reduced motion (`S.RM`). */
export function chimeStep(celebrate = false) {
  if (S.RM) return
  try {
    const a = ctx(),
      t = a.currentTime,
      notes = celebrate ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880]
    notes.forEach((f, i) => {
      const at = t + i * 0.055,
        g = a.createGain(),
        os = a.createOscillator()
      os.type = 'square'
      os.frequency.setValueAtTime(f, at)
      g.gain.setValueAtTime(0.0001, at)
      g.gain.exponentialRampToValueAtTime(0.055, at + 0.008)
      g.gain.exponentialRampToValueAtTime(0.0001, at + (celebrate ? 0.14 : 0.09))
      os.connect(g).connect(a.destination)
      os.start(at)
      os.stop(at + (celebrate ? 0.15 : 0.1))
    })
  } catch (e) {
    /* no audio */
  }
}

/** Crisp square-pixel click interval for group bind (`unbind=false`) or unbind (`unbind=true`); quiet in `S.RM`. */
export function chimeBond(unbind = false) {
  if (S.RM) return
  try {
    const a = ctx(),
      t = a.currentTime,
      notes = unbind ? [660, 440] : [440, 660]
    notes.forEach((f, i) => {
      const at = t + i * 0.04,
        g = a.createGain(),
        os = a.createOscillator()
      os.type = 'square'
      os.frequency.setValueAtTime(f, at)
      g.gain.setValueAtTime(0.0001, at)
      g.gain.exponentialRampToValueAtTime(0.05, at + 0.006)
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.065)
      os.connect(g).connect(a.destination)
      os.start(at)
      os.stop(at + 0.07)
    })
  } catch (e) {
    /* no audio */
  }
}
