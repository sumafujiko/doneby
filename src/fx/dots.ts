// The dot field behind the top of the page.
import { S } from '../core/state'
import { $ } from '../core/util'
import { RETRO } from '../features/settings/theme'

/* hero dot field: square pixels that swell and turn red near the pointer */
export function startDots() {
  const cv = $<HTMLCanvasElement>('dots'),
    hero = $('hero'),
    ctx = cv.getContext('2d')!
  let W = 0,
    H = 0,
    dpr = 1,
    px = -999,
    py = -999,
    act = 0,
    raf = 0,
    cols = { dot: '', acc: '' }
  const probe = document.createElement('i')
  probe.style.display = 'none'
  hero.appendChild(probe)
  const res = (v: string) => {
    probe.style.color = v
    return getComputedStyle(probe).color
  }
  const css = () => {
    cols = { dot: res('var(--mut)'), acc: res('var(--acc)') }
  }
  window.addEventListener('themechange', () => {
    css()
    draw()
  })
  const size = () => {
    const r = hero.getBoundingClientRect()
    dpr = Math.min(2, devicePixelRatio || 1)
    W = r.width
    H = r.height
    cv.width = W * dpr
    cv.height = H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    css()
    draw()
  }
  const G = 14,
    R0 = 1.1,
    REACH = 130
  function draw() {
    ctx.clearRect(0, 0, W, H)
    for (let y = G / 2; y < H; y += G)
      for (let x = G / 2; x < W; x += G) {
        const fade = Math.min(1, y / (H * 0.25), (H - y) / (H * 0.3))
        if (fade <= 0) continue
        const d = Math.hypot(x - px, y - py),
          k = act * Math.max(0, 1 - d / REACH),
          e0 = k * k * (3 - 2 * k),
          e = RETRO ? Math.round(e0 * 4) / 4 : e0
        const r = R0 + e * 2.6,
          ox = d ? ((x - px) / d) * e * 4 : 0,
          oy = d ? ((y - py) / d) * e * 4 : 0
        ctx.globalAlpha = fade * (e > 0.05 ? 0.4 + e * 0.6 : 0.32)
        ctx.fillStyle = e > 0.12 ? cols.acc : cols.dot
        const q = Math.max(2, Math.round(r * 2))
        ctx.fillRect(Math.round(x + ox - q / 2), Math.round(y + oy - q / 2), q, q)
      }
    ctx.globalAlpha = 1
  }
  let lastD = 0
  const loop = (t: number) => {
    if (RETRO && t - lastD < 80) {
      raf = requestAnimationFrame(loop)
      return
    }
    lastD = t
    draw()
    if (inside) {
      act = Math.min(1, act + (RETRO ? 0.14 : 0.12))
    } else {
      act *= RETRO ? 0.8 : 0.88
    }
    if (inside || act > 0.01) {
      raf = requestAnimationFrame(loop)
    } else {
      act = 0
      raf = 0
      draw()
    }
  }
  let inside = false
  const kick = () => {
    if (!raf && !S.RM) raf = requestAnimationFrame(loop)
  }
  hero.addEventListener(
    'pointermove',
    e => {
      const r = hero.getBoundingClientRect()
      px = e.clientX - r.left
      py = e.clientY - r.top
      inside = true
      kick()
    },
    { passive: true },
  )
  hero.addEventListener(
    'pointerdown',
    e => {
      const r = hero.getBoundingClientRect()
      px = e.clientX - r.left
      py = e.clientY - r.top
      inside = true
      kick()
    },
    { passive: true },
  )
  hero.addEventListener('pointerleave', () => {
    inside = false
    kick()
  })
  hero.addEventListener('pointerup', e => {
    if (e.pointerType !== 'mouse') {
      inside = false
      kick()
    }
  })
  new ResizeObserver(size).observe(hero)
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    css()
    draw()
  })
  new MutationObserver(() => {
    css()
    draw()
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
}
