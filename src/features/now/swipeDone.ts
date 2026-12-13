// Play-mode swipe-right to confirm completion (opposite/complementary green gradient + pixel checkmark cue).
// Shared by the // list panel and Play-mode tree leaves so both feel identical and never fight vertical scroll.
import type { Item } from '../../core/types'
import { isPlay, isRep } from '../../core/plan'
import { repsDoneOf } from '../../core/reps'
import { S } from '../../core/state'
import { PX_CHECK } from '../../fx/icons'

/**
 * Attach a swipe-right-to-complete gesture on `el` (a list row or a Play-mode leaf card).
 * Sweeps a live confirmation-green pixel gradient from left to right; releasing past the threshold flashes
 * green and calls `onComplete()`. Letting go early or pressing Esc springs cleanly back.
 */
export function bindPlaySwipe(el: HTMLElement, it: Item, onComplete: () => void) {
  el.onpointerdown = (e: PointerEvent) => {
    if (!isPlay() || it.status === 'done') return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if ((e.target as HTMLElement).closest('button, a, input, select')) return

    const x0 = e.clientX,
      y0 = e.clientY,
      pid = e.pointerId
    const threshold = Math.min(84, Math.max(52, el.offsetWidth * 0.28))
    const doneText = isRep(it) && repsDoneOf(it) + 1 < (it.reps || 0) ? 'SET DONE' : 'DONE'
    let active = false,
      ready = false,
      cue: HTMLSpanElement | null = null

    const cleanup = () => {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', onUp)
      document.removeEventListener('pointercancel', onCancel)
      document.removeEventListener('keydown', onKey)
      try {
        if (el.hasPointerCapture(pid)) el.releasePointerCapture(pid)
      } catch (_) {}
      el.classList.remove('swpDone', 'swpReady')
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
        dy = ev.clientY - y0
      if (!active) {
        if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) return cleanup()
        if (dx < 10 || dx <= Math.abs(dy) * 1.2) return
        active = true
        try {
          el.setPointerCapture(pid)
        } catch (_) {}
        el.classList.add('swpDone')
        cue = document.createElement('span')
        cue.className = 'swpCue'
        cue.innerHTML = PX_CHECK + '<b>swipe</b>'
        el.appendChild(cue)
      }
      const clamped = Math.max(0, dx)
      const pct = Math.min(100, (clamped / threshold) * 100)
      const shift = Math.min(18, clamped * 0.22)
      el.style.setProperty('--swp', pct.toFixed(1) + '%')
      el.style.setProperty('--swx', shift.toFixed(1) + 'px')
      const nowReady = clamped >= threshold
      if (nowReady !== ready) {
        ready = nowReady
        el.classList.toggle('swpReady', ready)
        if (cue) cue.innerHTML = PX_CHECK + '<b>' + (ready ? doneText : 'swipe') + '</b>'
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
      setTimeout(() => {
        el.classList.remove('swpDone', 'swpReady', 'swpConfirm')
        el.style.removeProperty('--swp')
        el.style.removeProperty('--swx')
        cue?.remove()
        onComplete()
      }, 240)
    }

    const onCancel = () => cleanup()

    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onUp)
    document.addEventListener('pointercancel', onCancel)
    document.addEventListener('keydown', onKey)
  }
}
