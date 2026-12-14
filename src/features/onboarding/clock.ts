// Game-like interactive 24-hour pixel Wake/Bed clock ring with daylight/night arc from core/sun.ts,
// draggable/tappable square-pixel handles, keyboard arrow support, and native <input type="time"> fallbacks.
import {
  CLOCK_STEP_MIN,
  angleToMinutes,
  arcPath24h,
  awakeDurationMinutes,
  circularMinuteDiff,
  daylightArcForClock,
  formatAwakeDuration,
  hhmmToMinutes,
  minutesToAngle,
  minutesToHHMM,
  normalizeMinutes,
  pointerToAngle,
  polarPoint,
} from '../../core/clockMath'
import type { City } from '../../core/sun'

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

const SIZE = 220
const CX = 110
const CY = 110
const R_SKY = 74
const R_AWAKE = 89

function buildTicks(): string {
  let out = ''
  for (let i = 0; i < 48; i++) {
    const major = i % 2 === 0
    const cardinal = i % 12 === 0
    const deg = i * 7.5
    const w = cardinal ? 4 : major ? 3 : 2
    const h = cardinal ? 8 : major ? 5 : 3
    const y = cardinal ? 4 : major ? 6 : 8
    out +=
      '<rect class="clk-tk' +
      (cardinal ? ' q' : major ? ' h' : '') +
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
  const labels: [string, number, number][] = [
    ['00', CX, 28],
    ['06', 194, CY + 4],
    ['12', CX, 198],
    ['18', 26, CY + 4],
  ]
  for (const [txt, x, y] of labels) {
    out += `<text class="clk-ql" x="${x}" y="${y}">${txt}</text>`
  }
  return out
}

const TICKS_SVG = buildTicks()

/** Mount the interactive 24h pixel Wake/Bed ring + accessible native time inputs into `host`. */
export function mountWakeBedClock(host: HTMLElement, opts: WakeBedClockOptions): WakeBedClockHandle {
  let wakeMin = hhmmToMinutes(opts.wakeTime, 7 * 60)
  let bedMin = hhmmToMinutes(opts.bedTime, 23 * 60)
  let city: City | null = opts.city ?? null
  let dragging: 'wake' | 'bed' | null = null

  host.innerHTML =
    '<div class="ob-clkWrap">' +
    '<div class="ob-clkDial" id="obClkDial">' +
    '<svg class="ob-clkSvg" viewBox="0 0 220 220" aria-hidden="true" shape-rendering="crispEdges">' +
    TICKS_SVG +
    '<circle class="clk-night" cx="110" cy="110" r="' +
    R_SKY +
    '"/>' +
    '<path class="clk-twi" id="clkDawn"/>' +
    '<path class="clk-twi" id="clkDusk"/>' +
    '<path class="clk-day" id="clkDay"/>' +
    '<path class="clk-awake" id="clkAwake"/>' +
    '</svg>' +
    '<div class="ob-clkCenter" aria-live="polite">' +
    '<b class="ob-clkSpan dot" id="clkSpan"></b>' +
    '<span class="ob-clkRange" id="clkRange"></span>' +
    '<small class="ob-clkSun" id="clkSun"></small>' +
    '</div>' +
    '<button type="button" class="ob-clkH wake" id="clkWakeH" role="slider" aria-label="Usual wake-up time" aria-valuemin="0" aria-valuemax="1425">☀</button>' +
    '<button type="button" class="ob-clkH bed" id="clkBedH" role="slider" aria-label="Usual bedtime" aria-valuemin="0" aria-valuemax="1425">☾</button>' +
    '</div>' +
    '<div class="ob-clkInputs">' +
    '<label class="ob-clkFld"><span>☀ wake</span><input class="tin" id="clkWakeIn" type="time" aria-label="Usual wake-up time (24h)"></label>' +
    '<label class="ob-clkFld"><span>☾ bed</span><input class="tin" id="clkBedIn" type="time" aria-label="Usual bedtime (24h)"></label>' +
    '</div>' +
    '</div>'

  const dialEl = host.querySelector<HTMLElement>('#obClkDial')!
  const dawnPath = host.querySelector<SVGPathElement>('#clkDawn')!
  const duskPath = host.querySelector<SVGPathElement>('#clkDusk')!
  const dayPath = host.querySelector<SVGPathElement>('#clkDay')!
  const awakePath = host.querySelector<SVGPathElement>('#clkAwake')!
  const spanEl = host.querySelector<HTMLElement>('#clkSpan')!
  const rangeEl = host.querySelector<HTMLElement>('#clkRange')!
  const sunEl = host.querySelector<HTMLElement>('#clkSun')!
  const wakeBtn = host.querySelector<HTMLButtonElement>('#clkWakeH')!
  const bedBtn = host.querySelector<HTMLButtonElement>('#clkBedH')!
  const wakeIn = host.querySelector<HTMLInputElement>('#clkWakeIn')!
  const bedIn = host.querySelector<HTMLInputElement>('#clkBedIn')!

  const emit = () => opts.onChange(minutesToHHMM(wakeMin), minutesToHHMM(bedMin))

  const drawSky = () => {
    const sky = daylightArcForClock(city)
    dawnPath.setAttribute('d', sky.dawn ? arcPath24h(CX, CY, R_SKY, sky.dawn[0], sky.dawn[1]) : '')
    duskPath.setAttribute('d', sky.dusk ? arcPath24h(CX, CY, R_SKY, sky.dusk[0], sky.dusk[1]) : '')
    dayPath.setAttribute('d', sky.daylight ? arcPath24h(CX, CY, R_SKY, sky.daylight[0], sky.daylight[1]) : '')
    if (sky.polarNight) {
      sunEl.textContent = 'polar night'
    } else if (sky.polarDay) {
      sunEl.textContent = 'midnight sun'
    } else if (sky.riseMin != null && sky.setMin != null) {
      sunEl.textContent =
        (city ? city.name + ' · ' : '') +
        '☀ ' +
        minutesToHHMM(sky.riseMin) +
        ' · ☾ ' +
        minutesToHHMM(sky.setMin)
    } else {
      sunEl.textContent = ''
    }
  }

  const drawHands = () => {
    const wakeStr = minutesToHHMM(wakeMin)
    const bedStr = minutesToHHMM(bedMin)
    const awakeMin = awakeDurationMinutes(wakeMin, bedMin)

    awakePath.setAttribute('d', arcPath24h(CX, CY, R_AWAKE, wakeMin, bedMin))
    spanEl.textContent = formatAwakeDuration(awakeMin)
    rangeEl.textContent = `${wakeStr} → ${bedStr}`

    const wp = polarPoint(CX, CY, R_AWAKE, minutesToAngle(wakeMin))
    wakeBtn.style.left = ((wp.x / SIZE) * 100).toFixed(2) + '%'
    wakeBtn.style.top = ((wp.y / SIZE) * 100).toFixed(2) + '%'
    wakeBtn.setAttribute('aria-valuenow', String(wakeMin))
    wakeBtn.setAttribute('aria-valuetext', wakeStr)

    const bp = polarPoint(CX, CY, R_AWAKE, minutesToAngle(bedMin))
    bedBtn.style.left = ((bp.x / SIZE) * 100).toFixed(2) + '%'
    bedBtn.style.top = ((bp.y / SIZE) * 100).toFixed(2) + '%'
    bedBtn.setAttribute('aria-valuenow', String(bedMin))
    bedBtn.setAttribute('aria-valuetext', bedStr)

    if (wakeIn.value !== wakeStr) wakeIn.value = wakeStr
    if (bedIn.value !== bedStr) bedIn.value = bedStr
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
    drawHands()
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

  const bindSliderKeys = (btn: HTMLButtonElement, which: 'wake' | 'bed') => {
    btn.onkeydown = e => {
      let delta = 0
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = CLOCK_STEP_MIN
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = -CLOCK_STEP_MIN
      else if (e.key === 'PageUp') delta = 60
      else if (e.key === 'PageDown') delta = -60
      else return
      e.preventDefault()
      if (which === 'wake') wakeMin = normalizeMinutes(wakeMin + delta)
      else bedMin = normalizeMinutes(bedMin + delta)
      drawHands()
      emit()
    }
  }

  dialEl.addEventListener('pointerdown', onDialDown)
  dialEl.addEventListener('pointermove', onDialMove)
  dialEl.addEventListener('pointerup', endDrag)
  dialEl.addEventListener('pointercancel', endDrag)

  bindSliderKeys(wakeBtn, 'wake')
  bindSliderKeys(bedBtn, 'bed')

  wakeIn.onchange = () => {
    if (!wakeIn.value) return
    wakeMin = hhmmToMinutes(wakeIn.value, wakeMin)
    drawHands()
    emit()
  }
  bedIn.onchange = () => {
    if (!bedIn.value) return
    bedMin = hhmmToMinutes(bedIn.value, bedMin)
    drawHands()
    emit()
  }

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
      drawHands()
    },
    getTimes() {
      return { wakeTime: minutesToHHMM(wakeMin), bedTime: minutesToHHMM(bedMin) }
    },
    dispose() {
      dialEl.removeEventListener('pointerdown', onDialDown)
      dialEl.removeEventListener('pointermove', onDialMove)
      dialEl.removeEventListener('pointerup', endDrag)
      dialEl.removeEventListener('pointercancel', endDrag)
    },
  }
}
