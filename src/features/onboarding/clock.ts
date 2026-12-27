// The wake & bed clock: a full 24-hour pixel ring with the daylight arc from core/sun.ts. The sun (wake-up) and
// moon (bedtime) ride the ring: drag either one round its track, tap the ring to move the nearer one, or type exact
// 24-hour times in the fields above. The awake stretch is a solid arc, the estimated sleep a dim crackling one, and
// a line joins the sun and moon across the dial. Typed changes glide; drags follow the pointer exactly.
import {
  CLOCK_STEP_MIN,
  angleToMinutes,
  arcPath24h,
  awakeDurationMinutes,
  circularMinuteDiff,
  daylightArcForClock,
  hhmmToMinutes,
  hourLabels24,
  lerpMinutes,
  minutesToAngle,
  minutesToHHMM,
  normalizeMinutes,
  parse24h,
  pointerToAngle,
  polarPoint,
  sleepDurationMinutes,
} from '../../core/clockMath'
import { S } from '../../core/state'
import { hmin } from '../../core/time'
import type { City } from '../../core/sun'
import { tx } from '../settings/lang'

export interface WakeBedClockOptions {
  wakeTime: string
  bedTime: string
  city?: City | null
  onChange: (wakeHHMM: string, bedHHMM: string) => void
}

export interface WakeBedClockHandle {
  setCity(city: City | null | undefined): void
  setTimes(wakeHHMM: string, bedHHMM: string): void
  getTimes(): { wakeTime: string; bedTime: string }
  dispose(): void
}

/** The SVG is drawn on a 220 × 220 grid, padded so the hour labels can sit outside the ticks. */
const SIZE = 220
const PAD = 22
const VB = SIZE + PAD * 2
const CX = 110
const CY = 110
const R_SKY = 74
const R_AWAKE = 89
const R_LABEL = 121

function buildTicks(): string {
  let out = ''
  for (let i = 0; i < 48; i++) {
    const major = i % 2 === 0
    const cardinal = i % 6 === 0
    const deg = i * 7.5
    const w = cardinal ? 4 : major ? 3 : 2
    const h = cardinal ? 8 : major ? 5 : 3
    const y = cardinal ? 4 : major ? 6 : 8
    out +=
      '<rect class="clk-tk' +
      (cardinal ? ' q' : major ? ' hr' : '') +
      '" x="' +
      (CX - w / 2) +
      '" y="' +
      y +
      '" width="' +
      w +
      '" height="' +
      h +
      '" transform="rotate(' +
      deg +
      ' ' +
      CX +
      ' ' +
      CY +
      ')"/>'
  }
  for (const [txt, deg] of hourLabels24(3)) {
    const p = polarPoint(CX, CY, R_LABEL, deg)
    out += `<text class="clk-ql${deg % 90 === 0 ? ' q' : ''}" x="${p.x.toFixed(1)}" y="${(p.y + 4).toFixed(1)}">${txt}</text>`
  }
  return out
}

const TICKS_SVG = buildTicks()
const pct = (v: number) => (((v + PAD) / VB) * 100).toFixed(2) + '%'
const GLIDE_MS = 280

/** Mount the interactive 24h pixel Wake/Bed ring + exact 24-hour time fields into `host`. */
export function mountWakeBedClock(host: HTMLElement, opts: WakeBedClockOptions): WakeBedClockHandle {
  let wakeMin = hhmmToMinutes(opts.wakeTime, 7 * 60)
  let bedMin = hhmmToMinutes(opts.bedTime, 23 * 60)
  /** where the handles are drawn right now (differs from wakeMin/bedMin only while gliding) */
  let shownWake = wakeMin
  let shownBed = bedMin
  let glide = 0
  let city: City | null = opts.city ?? null
  let dragging: 'wake' | 'bed' | null = null

  host.innerHTML =
    '<div class="ob-clkWrap">' +
    '<div class="ob-clkInputs">' +
    '<label class="ob-clkFld wake"><span>' +
    tx('☀ wake') +
    '</span><input class="tin" id="clkWakeIn" type="text" inputmode="numeric" maxlength="5" autocomplete="off" aria-label="' +
    tx('Usual wake-up time, 24-hour HH:MM') +
    '"></label>' +
    '<label class="ob-clkFld bed"><span>' +
    tx('☾ bed') +
    '</span><input class="tin" id="clkBedIn" type="text" inputmode="numeric" maxlength="5" autocomplete="off" aria-label="' +
    tx('Usual bedtime, 24-hour HH:MM') +
    '"></label>' +
    '</div>' +
    '<div class="ob-clkDial" id="obClkDial">' +
    '<svg class="ob-clkSvg" viewBox="' +
    -PAD +
    ' ' +
    -PAD +
    ' ' +
    VB +
    ' ' +
    VB +
    '" aria-hidden="true" shape-rendering="crispEdges">' +
    TICKS_SVG +
    '<circle class="clk-night" cx="110" cy="110" r="' +
    R_SKY +
    '"/>' +
    '<path class="clk-twi" id="clkDawn"/>' +
    '<path class="clk-twi" id="clkDusk"/>' +
    '<path class="clk-day" id="clkDay"/>' +
    '<path class="clk-sleep" id="clkSleep"/>' +
    '<path class="clk-awake" id="clkAwake"/>' +
    '<line class="clk-chord" id="clkChord"/>' +
    '</svg>' +
    '<div class="ob-clkCenter" aria-live="polite">' +
    '<b class="ob-clkSpan dot" id="clkSpan"></b>' +
    '<span class="ob-clkRange" id="clkRange"></span>' +
    '<small class="ob-clkSleepT" id="clkSleepT"></small>' +
    '<small class="ob-clkSun" id="clkSun"></small>' +
    '</div>' +
    '<button type="button" class="ob-clkH wake" id="clkWakeH" role="slider" aria-label="' +
    tx('Usual wake-up time') +
    '" aria-valuemin="0" aria-valuemax="1425">☀</button>' +
    '<button type="button" class="ob-clkH bed" id="clkBedH" role="slider" aria-label="' +
    tx('Usual bedtime') +
    '" aria-valuemin="0" aria-valuemax="1425">☾</button>' +
    '</div>' +
    '</div>'

  const q = <T extends Element>(sel: string) => host.querySelector<T>(sel)!
  const dialEl = q<HTMLElement>('#obClkDial')
  const dawnPath = q<SVGPathElement>('#clkDawn')
  const duskPath = q<SVGPathElement>('#clkDusk')
  const dayPath = q<SVGPathElement>('#clkDay')
  const sleepPath = q<SVGPathElement>('#clkSleep')
  const awakePath = q<SVGPathElement>('#clkAwake')
  const chord = q<SVGLineElement>('#clkChord')
  const spanEl = q<HTMLElement>('#clkSpan')
  const rangeEl = q<HTMLElement>('#clkRange')
  const sleepEl = q<HTMLElement>('#clkSleepT')
  const sunEl = q<HTMLElement>('#clkSun')
  const wakeBtn = q<HTMLButtonElement>('#clkWakeH')
  const bedBtn = q<HTMLButtonElement>('#clkBedH')
  const wakeIn = q<HTMLInputElement>('#clkWakeIn')
  const bedIn = q<HTMLInputElement>('#clkBedIn')

  const emit = () => opts.onChange(minutesToHHMM(wakeMin), minutesToHHMM(bedMin))

  const drawSky = () => {
    const sky = daylightArcForClock(city)
    dawnPath.setAttribute('d', sky.dawn ? arcPath24h(CX, CY, R_SKY, sky.dawn[0], sky.dawn[1]) : '')
    duskPath.setAttribute('d', sky.dusk ? arcPath24h(CX, CY, R_SKY, sky.dusk[0], sky.dusk[1]) : '')
    dayPath.setAttribute('d', sky.daylight ? arcPath24h(CX, CY, R_SKY, sky.daylight[0], sky.daylight[1]) : '')
    if (sky.polarNight) sunEl.textContent = tx('polar night')
    else if (sky.polarDay) sunEl.textContent = tx('midnight sun')
    else if (sky.riseMin != null && sky.setMin != null) {
      sunEl.textContent = ''
      if (city) {
        const citySpan = document.createElement('span')
        citySpan.textContent = city.name
        sunEl.append(citySpan, document.createElement('br'))
      }
      const times = document.createElement('span')
      times.style.whiteSpace = 'nowrap'
      times.textContent = '☀ ' + minutesToHHMM(sky.riseMin) + ' · ☾ ' + minutesToHHMM(sky.setMin)
      sunEl.append(times)
    } else sunEl.textContent = ''
  }

  const placeHandle = (btn: HTMLButtonElement, min: number) => {
    const p = polarPoint(CX, CY, R_AWAKE, minutesToAngle(min))
    btn.style.left = pct(p.x)
    btn.style.top = pct(p.y)
    return p
  }

  /** Draw the ring for the handle positions being shown (`shownWake`/`shownBed`); labels show the real times. */
  const drawHands = () => {
    const wakeStr = minutesToHHMM(wakeMin)
    const bedStr = minutesToHHMM(bedMin)

    awakePath.setAttribute('d', arcPath24h(CX, CY, R_AWAKE, shownWake, shownBed))
    sleepPath.setAttribute('d', arcPath24h(CX, CY, R_AWAKE, shownBed, shownWake))
    const wp = placeHandle(wakeBtn, shownWake)
    const bp = placeHandle(bedBtn, shownBed)
    chord.setAttribute('x1', wp.x.toFixed(1))
    chord.setAttribute('y1', wp.y.toFixed(1))
    chord.setAttribute('x2', bp.x.toFixed(1))
    chord.setAttribute('y2', bp.y.toFixed(1))

    spanEl.textContent = tx('{t} awake', { t: hmin(awakeDurationMinutes(wakeMin, bedMin)) })
    rangeEl.textContent = `${wakeStr} → ${bedStr}`
    const sl = sleepDurationMinutes(wakeMin, bedMin)
    sleepEl.textContent = tx('sleep about {t}', { t: hmin(sl) })
    dialEl.classList.toggle('short', sl < 6 * 60)

    wakeBtn.setAttribute('aria-valuenow', String(wakeMin))
    wakeBtn.setAttribute('aria-valuetext', wakeStr)
    bedBtn.setAttribute('aria-valuenow', String(bedMin))
    bedBtn.setAttribute('aria-valuetext', bedStr)
    if (document.activeElement !== wakeIn && wakeIn.value !== wakeStr) wakeIn.value = wakeStr
    if (document.activeElement !== bedIn && bedIn.value !== bedStr) bedIn.value = bedStr
  }

  /** Jump the drawing to the real times (drags). */
  const snapShown = () => {
    cancelAnimationFrame(glide)
    shownWake = wakeMin
    shownBed = bedMin
    drawHands()
  }
  /** Glide the handles round their track to the real times (typed or keyboard changes). */
  const glideShown = () => {
    cancelAnimationFrame(glide)
    if (S.RM) return snapShown()
    const w0 = shownWake,
      b0 = shownBed,
      t0 = performance.now()
    const stepFn = (now: number) => {
      const k = Math.min(1, (now - t0) / GLIDE_MS)
      const e = 1 - Math.pow(1 - k, 3)
      shownWake = lerpMinutes(w0, wakeMin, e)
      shownBed = lerpMinutes(b0, bedMin, e)
      drawHands()
      if (k < 1) glide = requestAnimationFrame(stepFn)
      else snapShown()
    }
    glide = requestAnimationFrame(stepFn)
  }

  const pointerMinutes = (e: PointerEvent): number => {
    const r = dialEl.getBoundingClientRect()
    const dx = e.clientX - (r.left + r.width / 2)
    const dy = e.clientY - (r.top + r.height / 2)
    return angleToMinutes(pointerToAngle(dx, dy), CLOCK_STEP_MIN)
  }

  const updateDragged = (e: PointerEvent) => {
    if (!dragging) return
    const next = pointerMinutes(e)
    if (dragging === 'wake') {
      if (next === wakeMin) return
      wakeMin = next
    } else {
      if (next === bedMin) return
      bedMin = next
    }
    snapShown()
    emit()
  }

  const startDrag = (which: 'wake' | 'bed', e: PointerEvent) => {
    e.preventDefault()
    dragging = which
    dialEl.classList.add('scrub')
    wakeBtn.classList.toggle('active', which === 'wake')
    bedBtn.classList.toggle('active', which === 'bed')
    try {
      dialEl.setPointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
    updateDragged(e)
  }

  const onDialDown = (e: PointerEvent) => {
    const target = e.target as HTMLElement
    if (target.closest('#clkWakeH')) return startDrag('wake', e)
    if (target.closest('#clkBedH')) return startDrag('bed', e)
    const clickedMin = pointerMinutes(e)
    const closer =
      circularMinuteDiff(clickedMin, wakeMin) <= circularMinuteDiff(clickedMin, bedMin) ? 'wake' : 'bed'
    startDrag(closer, e)
  }
  const onDialMove = (e: PointerEvent) => {
    if (dragging) updateDragged(e)
  }
  const endDrag = () => {
    if (!dragging) return
    dragging = null
    dialEl.classList.remove('scrub')
    wakeBtn.classList.remove('active')
    bedBtn.classList.remove('active')
  }

  const nudge = (which: 'wake' | 'bed', delta: number) => {
    if (which === 'wake') wakeMin = normalizeMinutes(wakeMin + delta)
    else bedMin = normalizeMinutes(bedMin + delta)
    glideShown()
    emit()
  }
  const bindSliderKeys = (btn: HTMLButtonElement, which: 'wake' | 'bed') => {
    btn.onkeydown = e => {
      let delta = 0
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = CLOCK_STEP_MIN
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = -CLOCK_STEP_MIN
      else if (e.key === 'PageUp') delta = 60
      else if (e.key === 'PageDown') delta = -60
      else return
      e.preventDefault()
      nudge(which, delta)
    }
  }

  /** Exact 24h fields: they update the ring as soon as a full time is typed; arrows step 15 minutes. */
  const bindField = (input: HTMLInputElement, which: 'wake' | 'bed') => {
    const apply = (final: boolean) => {
      const v = parse24h(input.value)
      if (!v) {
        if (final) input.value = minutesToHHMM(which === 'wake' ? wakeMin : bedMin)
        input.classList.toggle('bad', !final && input.value.trim().length >= 3)
        return
      }
      input.classList.remove('bad')
      const m = hhmmToMinutes(v, which === 'wake' ? wakeMin : bedMin)
      if (which === 'wake') wakeMin = m
      else bedMin = m
      if (final) input.value = v
      glideShown()
      emit()
    }
    input.oninput = () => {
      if (/^\s*\d{1,2}[:.h]?\d{2}\s*$/.test(input.value)) apply(false)
    }
    input.onblur = () => apply(true)
    input.onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault()
        apply(true)
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        nudge(which, e.key === 'ArrowUp' ? CLOCK_STEP_MIN : -CLOCK_STEP_MIN)
        input.value = minutesToHHMM(which === 'wake' ? wakeMin : bedMin)
      }
    }
  }

  dialEl.addEventListener('pointerdown', onDialDown)
  dialEl.addEventListener('pointermove', onDialMove)
  dialEl.addEventListener('pointerup', endDrag)
  dialEl.addEventListener('pointercancel', endDrag)
  bindSliderKeys(wakeBtn, 'wake')
  bindSliderKeys(bedBtn, 'bed')
  bindField(wakeIn, 'wake')
  bindField(bedIn, 'bed')

  drawSky()
  drawHands()

  return {
    setCity(nextCity) {
      city = nextCity ?? null
      drawSky()
    },
    setTimes(w, b) {
      wakeMin = hhmmToMinutes(w, wakeMin)
      bedMin = hhmmToMinutes(b, bedMin)
      glideShown()
    },
    getTimes() {
      return { wakeTime: minutesToHHMM(wakeMin), bedTime: minutesToHHMM(bedMin) }
    },
    dispose() {
      cancelAnimationFrame(glide)
      dialEl.removeEventListener('pointerdown', onDialDown)
      dialEl.removeEventListener('pointermove', onDialMove)
      dialEl.removeEventListener('pointerup', endDrag)
      dialEl.removeEventListener('pointercancel', endDrag)
    },
  }
}
