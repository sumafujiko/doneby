// Play-mode tree leaf swipe-to-complete (complementary confirmation green gradient + pixel burst animation).
// Works horizontally on any open tree leaf in Play mode without fighting vertical scroll.
import type { Item } from '../../core/types'
import { langId, tr } from '../../core/i18n'
import { isPlay, isRep } from '../../core/plan'
import { repsDoneOf } from '../../core/reps'
import { S } from '../../core/state'
import { PX_CHECK } from '../../fx/icons'

/**
 * Attach a Play-mode swipe-to-complete gesture on an open tree leaf card (`.row > .it`).
 * Sweeps a live emerald-green pixel-stepped gradient across the leaf; releasing past threshold triggers
 * a crisp green confirmation flash & pixel burst, then calls `onComplete()`.
 */
export function bindPlaySwipe(el: HTMLElement, it: Item, onComplete: () => void) {
  el.onpointerdown = (e: PointerEvent) => {
    if (!isPlay() || it.status === 'done') return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if ((e.target as HTMLElement).closest('button, a, input, select')) return

    const x0 = e.clientX,
      y0 = e.clientY,
      pid = e.pointerId,
      lang = langId(S.set.lang)
    const threshold = Math.min(92, Math.max(52, el.offsetWidth * 0.28))
    const doneText =
      isRep(it) && repsDoneOf(it) + 1 < (it.reps || 0) ? tr(lang, 'swipeSetDone') : tr(lang, 'swipeDone')
    const cueIdle = tr(lang, 'swipeCue')
    let active = false,
      ready = false,
      dir = 1,
      cue: HTMLSpanElement | null = null

    const cleanup = () => {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', onUp)
      document.removeEventListener('pointercancel', onCancel)
      document.removeEventListener('keydown', onKey)
      try {
        if (el.hasPointerCapture(pid)) el.releasePointerCapture(pid)
      } catch (_) {}
      el.classList.remove('swpDone', 'swpReady', 'swpLeft')
      el.style.removeProperty('--swp')
      el.style.removeProperty('--swx')
      cue?.remove()
      cue = null
    }

    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && active) cleanup()
    }

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return
      const dx = ev.clientX - x0,
        dy = ev.clientY - y0,
        adx = Math.abs(dx)
      if (!active) {
        if (Math.abs(dy) > 14 && Math.abs(dy) > adx) return cleanup()
        if (adx < 10 || adx <= Math.abs(dy) * 1.2) return
        active = true
        dir = dx < 0 ? -1 : 1
        try {
          el.setPointerCapture(pid)
        } catch (_) {}
        el.classList.add('swpDone')
        if (dir < 0) el.classList.add('swpLeft')
        cue = document.createElement('span')
        cue.className = 'swpCue'
        cue.innerHTML = PX_CHECK + '<b>' + cueIdle + '</b>'
        el.appendChild(cue)
      }
      const dist = Math.max(0, dx * dir)
      const pct = Math.min(100, (dist / threshold) * 100)
      const shift = Math.min(20, dist * 0.24) * dir
      el.style.setProperty('--swp', pct.toFixed(1) + '%')
      el.style.setProperty('--swx', shift.toFixed(1) + 'px')
      const nowReady = dist >= threshold
      if (nowReady !== ready) {
        ready = nowReady
        el.classList.toggle('swpReady', ready)
        if (cue) cue.innerHTML = PX_CHECK + '<b>' + (ready ? doneText : cueIdle) + '</b>'
      }
    }

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return
      const commit = active && ready
      if (!commit) return cleanup()
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', onUp)
      document.removeEventListener('pointercancel', onCancel)
      document.removeEventListener('keydown', onKey)
      try {
        if (el.hasPointerCapture(pid)) el.releasePointerCapture(pid)
      } catch (_) {}
      if (S.RM) {
        cleanup()
        onComplete()
        return
      }
      el.style.setProperty('--swp', '100%')
      el.classList.add('swpConfirm')
      // square-pixel confirmation sparks
      ;[
        [-22, -16],
        [24, -14],
        [-18, 16],
        [22, 14],
      ].forEach(([sx, sy]) => {
        const sp = document.createElement('i')
        sp.className = 'swpSpark'
        el.appendChild(sp)
        sp.animate(
          [
            { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
            {
              transform: 'translate(calc(-50% + ' + sx + 'px), calc(-50% + ' + sy + 'px)) scale(0.5)',
              opacity: 0,
            },
          ],
          { duration: 260, easing: 'steps(4, end)', fill: 'forwards' },
        ).onfinish = () => sp.remove()
      })
      setTimeout(() => {
        el.classList.remove('swpDone', 'swpReady', 'swpLeft', 'swpConfirm')
        el.style.removeProperty('--swp')
        el.style.removeProperty('--swx')
        cue?.remove()
        onComplete()
      }, 260)
    }

    const onCancel = () => cleanup()

    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onUp)
    document.addEventListener('pointercancel', onCancel)
    document.addEventListener('keydown', onKey)
  }
}
