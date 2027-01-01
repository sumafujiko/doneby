// Non-blocking pixel celebration moments when finishing a task or finishing the whole day.
// Uses pointer-events: none so it never blocks the next tap, and respects S.RM.
import { feel } from './feel'
import { S } from '../core/state'
import { playDayDoneSound, playTaskDoneSound } from './sound'

function spawnBurst(count: number, big: boolean) {
  if (typeof document === 'undefined' || S.RM) return
  const host = document.createElement('div')
  host.className = big ? 'celLayer celBig' : 'celLayer'
  host.setAttribute('aria-hidden', 'true')

  const cx = window.innerWidth / 2
  const anchor = document.getElementById('now')
  const r = anchor?.getBoundingClientRect()
  const cy = big
    ? Math.min(window.innerHeight * 0.36, 260)
    : r && r.height > 40
      ? r.top + r.height * 0.42
      : window.innerHeight * 0.45

  const colors = ['var(--acc)', 'var(--ink)', 'var(--confirm)', 'var(--acc)']
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i')
    p.className = 'celPx'
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35
    const dist = big ? 70 + Math.random() * 140 : 42 + Math.random() * 72
    const dx = Math.round(Math.cos(angle) * dist)
    const dy = Math.round(Math.sin(angle) * dist - (big ? 28 : 14))
    const size = big ? (i % 3 === 0 ? 8 : 6) : i % 2 === 0 ? 6 : 4
    p.style.left = cx + 'px'
    p.style.top = cy + 'px'
    p.style.width = size + 'px'
    p.style.height = size + 'px'
    p.style.background = colors[i % colors.length]
    p.style.setProperty('--dx', dx + 'px')
    p.style.setProperty('--dy', dy + 'px')
    p.style.setProperty('--del', Math.round(big ? i * 5 : i * 3) + 'ms')
    host.appendChild(p)
  }

  if (big) {
    const stamp = document.createElement('div')
    stamp.className = 'celStamp'
    stamp.style.top = cy + 'px'
    stamp.textContent = 'DONE/BY ✓'
    host.appendChild(stamp)
  } else {
    const ring = document.createElement('span')
    ring.className = 'celRing'
    ring.style.left = cx + 'px'
    ring.style.top = cy + 'px'
    host.appendChild(ring)
  }

  document.body.appendChild(host)
  setTimeout(() => host.remove(), big ? 960 : 600)
}

/** Satisfying, instant, non-blocking moment when finishing one task. */
export function celebrateTask() {
  feel('done')
  playTaskDoneSound()
  spawnBurst(14, false)
}

/** Bigger, when the last must-do is finished. Under a second too. */
export function celebrateDay() {
  feel('big')
  playDayDoneSound()
  spawnBurst(32, true)
}
