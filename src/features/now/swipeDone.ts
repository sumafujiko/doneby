// Play-mode tree leaf 3D physical green swipe-to-complete across the spine.
// On the two-sided tree, swiping leans and physically flips the card over the spine like a 3D page turn
// with emerald confirmation green gradient & pixel sparks; on phones, slides with a crisp green flash.
import { isWide, suppressNextClick } from '../spine/dom'
import type { Item, Side } from '../../core/types'
import { langId, tr } from '../../core/i18n'
import { isPlay, isRep } from '../../core/plan'
import { repsDoneOf } from '../../core/reps'
import { S } from '../../core/state'
import { readKey, writeKey } from '../../core/store'
import { autoSideId, completedFlipSide } from '../../core/timeline'
import { $ } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { ease, quick } from '../spine/motion'
import { gust } from '../spine/swipe'
import { showPlayDoneUndo, snapshotForUndo } from './undoDone'

const SWIPE_HINT_KEY = 'dp-swipe-hint-seen'
/** Whether the user has completed at least one swipe on a task (hides the first-time hint). */
export const swipeHintSeen = (): boolean => readKey(SWIPE_HINT_KEY) === '1'
/** Mark the swipe hint as seen and remove any visible hint badges immediately. */
export function markSwipeHintSeen(): void {
  if (swipeHintSeen()) return
  writeKey(SWIPE_HINT_KEY, '1')
  document.querySelectorAll('.swipeHint').forEach(el => el.remove())
}

export type SwipeLeaf = {
  /** The tree the leaf hangs in: its middle is the spine the leaf turns over. */
  list: () => HTMLElement
  /** Whether the leaf can be swiped right now. */
  can: () => boolean
  /** Whether this swipe finishes the whole task (false: only one of its sets). */
  completes: () => boolean
  /** Side a finished leaf lands on. */
  target: (from: Side) => Side
  setSide: (side: Side) => void
  /** A card that is not on the tree (NOW): it slides, and never turns over the spine. */
  flat?: boolean
  /** Called on release, before the animation; the function it returns runs when the leaf has landed. */
  commit: () => () => void
}

/** Swipe-to-complete on an open leaf of today's tree in Play mode. */
export function bindPlaySwipe(el: HTMLElement, r: HTMLElement, it: Item, onComplete: () => void) {
  bindSwipe(el, r, {
    list: () => $('list'),
    can: () => isPlay() && it.status !== 'done',
    completes: () => !isRep(it) || repsDoneOf(it) + 1 >= (it.reps || 0),
    target: from => completedFlipSide(from, autoSideId(S.set.autoSide)),
    setSide: side => {
      it.side = side
    },
    commit: () => {
      const snap = snapshotForUndo(it)
      return () => {
        onComplete()
        showPlayDoneUndo(it, snap)
      }
    },
  })
}

/** The same swipe on the NOW card. */
export function bindNowSwipe(card: HTMLElement, it: Item, onDone: () => void) {
  bindSwipe(card, card, {
    list: () => card,
    can: () => true,
    completes: () => !isRep(it) || repsDoneOf(it) + 1 >= (it.reps || 0),
    target: from => from,
    setSide: () => {},
    flat: true,
    commit: () => onDone,
  })
}

/**
 * The swipe itself, shared by the real tree and the example on the landing page so both feel the same.
 * Sweeps a live emerald-green pixel-stepped gradient & 3D lean across the leaf; releasing past threshold
 * flips the card over the spine (when completing the card on wide screens) and commits.
 */
export function bindSwipe(el: HTMLElement, r: HTMLElement, leaf: SwipeLeaf) {
  const spineX = () => {
    const lr = leaf.list().getBoundingClientRect()
    return lr.left + lr.width / 2
  }
  el.onpointerdown = (e: PointerEvent) => {
    if (!leaf.can() || r.dataset.turning) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (!e.isPrimary && e.pointerType !== 'mouse') return
    if ((e.target as HTMLElement).closest('button:not(.hd):not(.lsB):not(.focusClk), a, input, select'))
      return

    const x0 = e.clientX,
      y0 = e.clientY,
      pid = e.pointerId,
      lang = langId(S.set.lang),
      wide = !leaf.flat && isWide(),
      curSide: Side = r.classList.contains('L') ? 'L' : 'R',
      targetSide: Side = leaf.target(curSide),
      completesCard = leaf.completes(),
      turnDir = targetSide === 'R' ? 1 : -1
    const threshold = Math.min(92, Math.max(52, el.offsetWidth * 0.28))
    const doneText = completesCard ? tr(lang, 'swipeDone') : tr(lang, 'swipeSetDone')
    const cueIdle = tr(lang, 'swipeCue')
    let active = false,
      ready = false,
      dir = 1,
      lean = 0,
      cue: HTMLSpanElement | null = null

    const clearStyles = () => {
      el.classList.remove('swpDone', 'swpReady', 'swpLeft', 'swpConfirm')
      el.style.removeProperty('--swp')
      el.style.removeProperty('--swx')
      el.style.rotate = ''
      el.style.translate = ''
      el.style.transformOrigin = ''
      r.style.perspective = ''
      r.style.removeProperty('--bskew')
      r.style.removeProperty('--bstretch')
      delete r.dataset.turning
      cue?.remove()
      cue = null
    }

    const detachListeners = () => {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', onUp)
      document.removeEventListener('pointercancel', onCancel)
      document.removeEventListener('pointerdown', onSecondPointer)
      document.removeEventListener('touchstart', onMultiTouch)
      document.removeEventListener('keydown', onKey)
      try {
        if (el.hasPointerCapture(pid)) el.releasePointerCapture(pid)
      } catch {
        /* ignore */
      }
    }

    const cleanup = (spring = false) => {
      detachListeners()
      const a0 = el.style.rotate,
        t0 = el.style.translate
      clearStyles()
      if (spring && wide && !S.RM && (a0 || t0)) {
        r.style.perspective = '1400px'
        el.style.transformOrigin = spineX() - el.getBoundingClientRect().left + 'px 50%'
        el.animate(
          [
            { rotate: a0 || '0deg', translate: t0 || '0 0' },
            { rotate: '0deg', translate: '0 0' },
          ],
          { duration: quick(280), easing: ease('cubic-bezier(.34,1.5,.64,1)') },
        ).onfinish = () => {
          el.style.transformOrigin = ''
          r.style.perspective = ''
        }
      }
    }

    const emitSparks = () => {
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
          { duration: quick(260), easing: ease('steps(4, end)'), fill: 'forwards' },
        ).onfinish = () => sp.remove()
      })
    }

    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && active) cleanup(true)
    }
    const onSecondPointer = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) cleanup(true)
    }
    const onMultiTouch = (ev: TouchEvent) => {
      if (ev.touches.length > 1) cleanup(true)
    }

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return
      const dx = ev.clientX - x0,
        dy = ev.clientY - y0,
        adx = Math.abs(dx)
      if (!active) {
        if (Math.abs(dy) > 14 && Math.abs(dy) > adx) return cleanup()
        if (adx <= 14 || adx <= Math.abs(dy) * 1.4) return
        active = true
        dir = dx < 0 ? -1 : 1
        try {
          el.setPointerCapture(pid)
        } catch {
          /* ignore */
        }
        el.classList.add('swpDone')
        if (dir < 0) el.classList.add('swpLeft')
        if (wide) {
          r.style.perspective = '1400px'
          el.style.transformOrigin = spineX() - el.getBoundingClientRect().left + 'px 50%'
        }
        cue = document.createElement('span')
        cue.className = 'swpCue'
        cue.innerHTML = PX_CHECK + '<b>' + cueIdle + '</b>'
        el.appendChild(cue)
      }
      const dist = Math.max(0, dx * dir)
      const pct = Math.min(100, (dist / threshold) * 100)
      el.style.setProperty('--swp', pct.toFixed(1) + '%')
      if (wide) {
        lean = (pct / 100) * 26
        el.style.rotate = 'y ' + (turnDir * lean).toFixed(1) + 'deg'
        el.style.translate = (turnDir * Math.min(12, dist * 0.14)).toFixed(1) + 'px 0'
        r.style.setProperty('--bskew', (turnDir * lean * 0.55).toFixed(1) + 'deg')
        r.style.setProperty('--bstretch', (1 + (pct / 100) * 0.22).toFixed(3))
      } else {
        const shift = Math.min(20, dist * 0.24) * dir
        el.style.setProperty('--swx', shift.toFixed(1) + 'px')
      }
      const nowReady = dist >= threshold
      if (nowReady !== ready) {
        ready = nowReady
        el.classList.toggle('swpReady', ready)
        if (cue) cue.innerHTML = PX_CHECK + '<b>' + (ready ? doneText : cueIdle) + '</b>'
      }
    }

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return
      const wasActive = active
      const commit = active && ready
      if (wasActive) suppressNextClick()
      if (!commit) return cleanup(true)
      detachListeners()
      markSwipeHintSeen()
      const finish = leaf.commit()
      if (S.RM) {
        if (completesCard) leaf.setSide(targetSide)
        clearStyles()
        finish()
        return
      }
      el.style.setProperty('--swp', '100%')
      emitSparks()

      // Wide screens: physically 3D-flip the card over the spine onto its completed side
      if (completesCard && wide && targetSide !== curSide) {
        r.dataset.turning = '1'
        gust(r, turnDir, 6, 1.2, leaf.list())
        const a0 = turnDir * lean
        el.style.rotate = ''
        el.style.translate = ''
        r.style.perspective = '1400px'
        el.style.transformOrigin = spineX() - el.getBoundingClientRect().left + 'px 50%'
        const half1 = el.animate(
          [
            { transform: 'rotateY(' + a0.toFixed(1) + 'deg)', filter: 'brightness(1.08)' },
            { transform: 'rotateY(' + 90 * turnDir + 'deg)', filter: 'brightness(0.7)' },
          ],
          {
            duration: quick(Math.max(120, Math.round(200 * (1 - Math.abs(a0) / 90))), 90),
            easing: ease('cubic-bezier(.45,0,.8,.45)'),
          },
        )
        half1.onfinish = () => {
          r.classList.remove('L', 'R')
          r.classList.add(targetSide)
          leaf.setSide(targetSide)
          el.classList.add('swpConfirm')
          el.style.transformOrigin = spineX() - el.getBoundingClientRect().left + 'px 50%'
          gust(r, turnDir, 5, 1.0, leaf.list())
          const half2 = el.animate(
            [
              { transform: 'rotateY(' + -90 * turnDir + 'deg)', filter: 'brightness(1.3)' },
              { transform: 'rotateY(' + 6 * turnDir + 'deg)', filter: 'brightness(1.05)', offset: 0.72 },
              { transform: 'rotateY(0deg)', filter: 'brightness(1)' },
            ],
            { duration: quick(300, 110), easing: ease('cubic-bezier(.2,.75,.3,1)') },
          )
          half2.onfinish = () => {
            clearStyles()
            finish()
          }
        }
        return
      }

      // Narrow screens or intermediate set on a multi-rep card: crisp green confirmation flash
      if (completesCard) leaf.setSide(targetSide)
      el.classList.add('swpConfirm')
      setTimeout(() => {
        clearStyles()
        finish()
      }, quick(260))
    }

    const onCancel = () => cleanup(true)

    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onUp)
    document.addEventListener('pointercancel', onCancel)
    document.addEventListener('pointerdown', onSecondPointer)
    document.addEventListener('touchstart', onMultiTouch, { passive: true })
    document.addEventListener('keydown', onKey)
  }
}
