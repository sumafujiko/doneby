// Text animations: number scramble (scan), split-flap (flipTo, flapIn) and money count-up.
// All of them respect the app's own reduced-motion setting (S.RM) and just set the text when it's on.
import { S } from '../core/state'
import { esc } from '../core/util'
import { eur } from '../core/time'

export type AnimEl = HTMLElement & {
  _scan?: number
  flaps?: (number | Animation)[]
  _flip?: number
  _flipTo?: string
  _flips?: Animation[]
}
const GLY = '0123456789#%&@$*+=?'

/** Set the text now, stopping a scramble that is still running (it would otherwise finish later with old text). */
export function setText(el: AnimEl, to: string) {
  if (el._scan) cancelAnimationFrame(el._scan)
  el._scan = 0
  el.classList.remove('scan')
  el.textContent = to
}

/** Scramble the characters, then lock them in left to right. `mag` (size of the change) sets the duration. */
export function scan(el: AnimEl, to: string, delay?: number, mag?: number) {
  const from = el.textContent || ''
  if (S.RM || from === to || !from) {
    setText(el, to)
    return
  }
  if (el._scan) cancelAnimationFrame(el._scan)
  el.classList.add('scan')
  el.classList.remove('glow')
  const n = to.length,
    chars: HTMLSpanElement[] = []
  el.textContent = ''
  for (let i = 0; i < n; i++) {
    const c = document.createElement('span')
    c.textContent = to[i]
    el.appendChild(c)
    chars.push(c)
  }
  const fixed = (ch: string) => /[\s:.,·\/€]/.test(ch)
  const m = mag ?? 20,
    t0 = performance.now() + (delay ?? 250),
    SCR = Math.min(520, 140 + m * 5),
    LOCK = Math.min(1600, Math.max(320, 240 + m * 14)),
    lockAt = (i: number) => SCR + ((i + 1) * LOCK) / n
  let last = 0
  const step = (t: number) => {
    const e = t - t0
    if (e >= SCR + LOCK + 40) {
      el._scan = 0
      chars.forEach((c, i) => {
        c.className = ''
        c.textContent = to[i]
      })
      el.textContent = to
      void el.offsetWidth
      el.classList.add('glow')
      return
    }
    const re = t - last > 55
    if (re) last = t
    chars.forEach((c, i) => {
      const ch = to[i]
      if (e < 0) {
        c.textContent = from[i] ?? ch
        return
      }
      if (fixed(ch)) {
        c.textContent = ch
        return
      }
      if (e >= lockAt(i)) {
        if (c.className !== 'lk') {
          c.className = 'lk'
          c.textContent = ch
        }
      } else if (re) {
        c.className = 'sc'
        c.textContent = GLY[(Math.random() * GLY.length) | 0]
      }
    })
    el._scan = requestAnimationFrame(step)
  }
  el._scan = requestAnimationFrame(step)
}

/** Split-flap entrance: each digit clacks through a couple of random digits, then lands; left to right, no fade.
 *  The final text is in el.dataset.v, one <span> per character. */
export function flapIn(el: AnimEl) {
  stopFlap(el)
  if (S.RM) return
  el.flaps = []
  const sp = [...el.children] as HTMLElement[]
  sp.forEach((s, i) => {
    const isD = /\d/.test(s.textContent || ''),
      n = isD ? 3 : 1
    let t = 60 + i * 55
    for (let j = 0; j < n; j++) {
      const last = j === n - 1,
        at = t
      el.flaps!.push(
        setTimeout(() => {
          const fin = (el.dataset.v || '')[i] ?? s.textContent
          s.textContent = last ? fin : String(Math.floor(Math.random() * 10))
          s.animate([{ transform: 'perspective(220px) rotateX(-90deg)' }, { transform: 'none' }], {
            duration: last ? 280 : 80,
            easing: last ? 'cubic-bezier(.34,1.56,.64,1)' : 'linear',
          })
        }, at),
      )
      if (j === 0)
        el.flaps!.push(
          s.animate(
            [
              { transform: 'perspective(220px) rotateX(-90deg)' },
              { transform: 'perspective(220px) rotateX(-90deg)' },
            ],
            { duration: at },
          ),
        )
      t += last ? 0 : 85
    }
  })
}
/** Stop a running flapIn and show the final text. */
export function stopFlap(el: AnimEl) {
  ;(el.flaps || []).forEach(f => (typeof f === 'number' ? clearTimeout(f) : f.cancel()))
  el.flaps = []
  const v = el.dataset.v
  if (v && el.children.length === v.length)
    ([...el.children] as HTMLElement[]).forEach((s, i) => (s.textContent = v[i]))
}
flapIn.stop = stopFlap

/** Split-flap change: only the characters that change flip over, one after another. */
export function flipTo(el: AnimEl, to: string, quiet?: boolean) {
  const spans = (s: string) =>
    s
      .split('')
      .map((c, i) => '<span style="--i:' + i + '">' + esc(c) + '</span>')
      .join('')
  // a newer flip replaces any flip still running: stop it and start from the text it was going to show,
  // so an old flip can't finish later and put stale digits back
  const tok = (el._flip = (el._flip || 0) + 1)
  const running = (el._flips || []).filter(a => a.playState === 'running' || a.playState === 'paused')
  if (running.length && el._flipTo !== undefined) {
    running.forEach(a => a.cancel())
    el.innerHTML = spans(el._flipTo)
  }
  el._flips = []
  el._flipTo = to
  const from = el.textContent || ''
  if (S.RM || !from || from.length !== to.length) {
    el.innerHTML = spans(to)
    return
  }
  if ([...el.children].length !== from.length || [...el.children].some(c => c.tagName !== 'SPAN'))
    el.innerHTML = spans(from)
  const sp = [...el.children] as HTMLElement[]
  let k = 0
  to.split('').forEach((c, i) => {
    const s = sp[i]
    if (s.textContent === c) return
    s.style.display = 'inline-block'
    const d = k++ * 70
    const a = s.animate(
      [
        { transform: 'perspective(240px) rotateX(0)' },
        { transform: 'perspective(240px) rotateX(88deg)', opacity: 0.6 },
      ],
      { duration: 150, delay: d, fill: 'forwards' },
    )
    el._flips!.push(a)
    a.onfinish = () => {
      if (el._flip !== tok) return
      s.textContent = c
      a.cancel()
      s.animate(
        [
          {
            transform: 'perspective(240px) rotateX(-88deg)',
            opacity: 0.6,
            color: quiet ? 'inherit' : 'var(--acc)',
          },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 200 },
      )
    }
  })
}

/** Count a euro amount up from the last value (kept in el.dataset.v). */
export function countUp(el: HTMLElement, to: number) {
  const from = parseFloat(el.dataset.v || '0')
  el.dataset.v = String(to)
  if (S.RM || from === to) {
    el.textContent = eur(to)
    return
  }
  const t0 = performance.now(),
    D0 = 1100
  const step = (t: number) => {
    const p = Math.min(1, (t - t0) / D0),
      e = 1 - Math.pow(1 - p, 3)
    el.textContent = eur(from + (to - from) * e)
    if (p < 1) requestAnimationFrame(step)
    else {
      el.classList.remove('glow')
      void el.offsetWidth
      el.classList.add('glow')
    }
  }
  requestAnimationFrame(step)
}
