// The zoom lens on the day (features/spine/scale.ts): one stretch of the day, between a top and a bottom bar, is
// drawn large; the rest at a smaller scale. No DOM: tests in tests/lens.test.ts.

export interface Lens {
  t0: number
  t1: number
}

const HOUR = 36e5

/** The pieces of [a, b] inside and outside the lens, in order, each with its px per minute. */
export function pieces(a: number, b: number, lens: Lens | null, inPpm: number, outPpm: number) {
  const out: { t0: number; t1: number; ppm: number }[] = []
  if (b <= a) return out
  if (!lens) return [{ t0: a, t1: b, ppm: inPpm }]
  const cut = [a, Math.max(a, Math.min(b, lens.t0)), Math.max(a, Math.min(b, lens.t1)), b]
  for (let i = 0; i < 3; i++) {
    const t0 = cut[i],
      t1 = cut[i + 1]
    if (t1 > t0) out.push({ t0, t1, ppm: i === 1 ? inPpm : outPpm })
  }
  return out
}

/** Height in px of [a, b] with the lens. */
export const lensPx = (a: number, b: number, lens: Lens | null, inPpm: number, outPpm: number) =>
  pieces(a, b, lens, inPpm, outPpm).reduce((s, p) => s + ((p.t1 - p.t0) / 6e4) * p.ppm, 0)

/** The four quarters of a day starting at day0 (midnight): 00–06, 06–12, 12–18, 18–24. */
export const quarters = (day0: number): Lens[] =>
  [0, 6, 12, 18].map(h => ({ t0: day0 + h * HOUR, t1: day0 + (h + 6) * HOUR }))

/**
 * Zoom around time t: factor < 1 narrows the lens (zoom in), > 1 widens it (zoom out). Kept within the day, at
 * least an hour wide; null once it covers the whole day (no lens).
 */
export function zoomAt(lens: Lens | null, t: number, factor: number, day0: number): Lens | null {
  const d1 = day0 + 24 * HOUR,
    cur = lens || { t0: day0, t1: d1 },
    w = Math.max(HOUR, Math.min(24 * HOUR, (cur.t1 - cur.t0) * factor))
  if (w >= 24 * HOUR) return null
  // keep t at the same place inside the lens
  const f = (t - cur.t0) / Math.max(1, cur.t1 - cur.t0)
  let t0 = t - f * w
  t0 = Math.max(day0, Math.min(d1 - w, t0))
  const snap = (x: number) => Math.round(x / 9e5) * 9e5 // quarter hours
  return { t0: snap(t0), t1: snap(t0 + w) }
}
