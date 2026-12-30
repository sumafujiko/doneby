// Original Web Audio sounds for doneby: 3 selectable packs (Glass, Arcade, Marimba) + Mute,
// distinct task-done and day-done moments, plus UI micro-sounds and timer alarms.
// Browsers only allow audio after a tap, so unlockAudio() runs on every pointerdown.
import { S } from '../core/state'
import type { SoundPack } from '../core/types'

export const SOUND_PACKS: readonly [SoundPack, string][] = [
  ['chime', 'Glass'],
  ['pixel', 'Arcade'],
  ['wood', 'Marimba'],
  ['mute', 'Mute'],
]

export const activeSoundPack = (): SoundPack => S.set.sound || 'chime'
export const isMuted = (): boolean => S.set.sound === 'mute'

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

function tone(
  a: AudioContext,
  startAt: number,
  freq: number,
  dur: number,
  gainPeak: number,
  type: OscillatorType,
  endFreq?: number,
) {
  const g = a.createGain(),
    os = a.createOscillator()
  os.type = type
  os.frequency.setValueAtTime(freq, startAt)
  if (endFreq !== undefined) os.frequency.exponentialRampToValueAtTime(endFreq, startAt + dur * 0.6)
  g.gain.setValueAtTime(0.0001, startAt)
  g.gain.exponentialRampToValueAtTime(gainPeak, startAt + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur)
  os.connect(g).connect(a.destination)
  os.start(startAt)
  os.stop(startAt + dur + 0.02)
}

/** Play our original task-complete sound for the selected pack (or a preview override). */
export function playTaskDoneSound(pack: SoundPack = activeSoundPack()) {
  if (pack === 'mute') return
  try {
    const a = ctx(),
      t = a.currentTime
    if (pack === 'pixel') {
      // Arcade: crisp retro rising 4-step chiptune sparkle
      ;[
        [523.25, 0, 0.085],
        [659.25, 0.055, 0.085],
        [783.99, 0.11, 0.095],
        [1046.5, 0.165, 0.24],
      ].forEach(([f, o, d]) => {
        tone(a, t + o, f, d, 0.09, 'square')
        tone(a, t + o, f * 2, d * 0.7, 0.03, 'triangle')
      })
      return
    }
    if (pack === 'wood') {
      // Marimba: warm tactile wooden double-knock triad
      ;[
        [392.0, 0, 0.18],
        [587.33, 0.075, 0.2],
        [783.99, 0.145, 0.3],
      ].forEach(([f, o, d]) => {
        tone(a, t + o, f, d, 0.2, 'triangle')
        tone(a, t + o, f * 3, 0.05, 0.05, 'sine')
      })
      return
    }
    // Glass (chime): clear harmonic bell triad with soft shimmer
    ;[
      [659.25, 0, 0.42],
      [987.77, 0.075, 0.48],
      [1318.51, 0.15, 0.62],
    ].forEach(([f, o, d]) => {
      tone(a, t + o, f, d, 0.16, 'sine')
      tone(a, t + o, f * 2, d * 0.5, 0.04, 'sine')
    })
  } catch (e) {
    /* no audio */
  }
}

/** Play a bigger, richer celebration sound when the whole day is finished. */
export function playDayDoneSound(pack: SoundPack = activeSoundPack()) {
  if (pack === 'mute') return
  try {
    const a = ctx(),
      t = a.currentTime
    if (pack === 'pixel') {
      // Arcade: bright triumphant 6-note fanfare
      ;[
        [523.25, 0, 0.09],
        [659.25, 0.065, 0.09],
        [783.99, 0.13, 0.09],
        [1046.5, 0.195, 0.18],
        [987.77, 0.31, 0.09],
        [1046.5, 0.39, 0.45],
        [1567.98, 0.39, 0.48],
      ].forEach(([f, o, d]) => tone(a, t + o, f, d, 0.085, 'square'))
      return
    }
    if (pack === 'wood') {
      // Marimba: full warm ascending wooden cascade
      ;[
        [261.63, 0, 0.24],
        [392.0, 0.07, 0.24],
        [523.25, 0.14, 0.26],
        [659.25, 0.21, 0.28],
        [783.99, 0.28, 0.34],
        [1046.5, 0.36, 0.58],
      ].forEach(([f, o, d]) => {
        tone(a, t + o, f, d, 0.18, 'triangle')
        tone(a, t + o, f * 3, 0.055, 0.045, 'sine')
      })
      return
    }
    // Glass (chime): lush rising chord with bell resonance
    ;[
      [523.25, 0, 0.55],
      [659.25, 0.08, 0.58],
      [783.99, 0.16, 0.62],
      [987.77, 0.24, 0.68],
      [1046.5, 0.34, 0.95],
      [1567.98, 0.34, 0.95],
    ].forEach(([f, o, d]) => {
      tone(a, t + o, f, d, 0.14, 'sine')
      tone(a, t + o, f * 2, d * 0.45, 0.035, 'sine')
    })
  } catch (e) {
    /* no audio */
  }
}

export function ding(soft?: boolean) {
  if (isMuted()) return
  if (!soft) return playTaskDoneSound()
  try {
    const a = ctx(),
      t = a.currentTime
    ;[
      [1318.5, 0],
      [1975.5, 0.09],
    ].forEach(([f, o]) => tone(a, t + o, f, 0.52, 0.11, 'sine'))
  } catch (e) {
    /* no audio */
  }
}

/** Short, crisp pop when the new-leaf speech bubble opens. */
export function pop() {
  if (isMuted()) return
  try {
    const a = ctx()
    tone(a, a.currentTime, 340, 0.075, 0.11, 'triangle', 720)
  } catch (e) {
    /* no audio */
  }
}

/** Short crisp metallic snip when deleting a break node on the spine. */
export function snip() {
  if (isMuted()) return
  try {
    const a = ctx()
    tone(a, a.currentTime, 1600, 0.05, 0.09, 'sawtooth', 420)
  } catch (e) {
    /* no audio */
  }
}

/** Soft two-note chime when 1 minute remains on a timer or rest. */
export function warnChime() {
  if (isMuted()) return
  try {
    const a = ctx(),
      t = a.currentTime
    ;[
      [784, 0],
      [1046.5, 0.11],
    ].forEach(([f, o]) => tone(a, t + o, f, 0.42, 0.14, 'sine'))
  } catch (e) {
    /* no audio */
  }
}

/** Timer alarm: `times` rounds of three rising notes, plus a vibration. */
export function beep(times?: number) {
  if (!isMuted()) {
    try {
      const a = ctx()
      a.resume().catch(() => {})
      const t = a.currentTime
      for (let r = 0; r < (times || 3); r++)
        [0, 0.18, 0.36].forEach((o, j) => {
          tone(a, t + r * 1.1 + o, [988, 1319, 1568][j], 0.35, 0.35, 'triangle')
        })
    } catch (e) {
      /* no audio */
    }
  }
  try {
    navigator.vibrate && navigator.vibrate([300, 120, 300, 120, 300])
  } catch (e) {
    /* no vibration */
  }
}

/** Crisp chip-style rising arpeggio for onboarding/mascot step transitions; quiet in reduced motion (`S.RM`). */
export function chimeStep(celebrate = false) {
  if (S.RM || isMuted()) return
  try {
    const a = ctx(),
      t = a.currentTime,
      notes = celebrate ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880]
    notes.forEach((f, i) => tone(a, t + i * 0.055, f, celebrate ? 0.14 : 0.09, 0.055, 'square'))
  } catch (e) {
    /* no audio */
  }
}

/** Crisp square-pixel click interval for group bind (`unbind=false`) or unbind (`unbind=true`); quiet in `S.RM`. */
export function chimeBond(unbind = false) {
  if (S.RM || isMuted()) return
  try {
    const a = ctx(),
      t = a.currentTime,
      notes = unbind ? [660, 440] : [440, 660]
    notes.forEach((f, i) => tone(a, t + i * 0.04, f, 0.065, 0.05, 'square'))
  } catch (e) {
    /* no audio */
  }
}
