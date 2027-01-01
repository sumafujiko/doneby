/** How long a leaf takes, drawn: one pixel for five minutes, at most forty. They light up while it runs. */
const PX = 5

export const pixelCount = (minutes: number): number =>
  Math.max(1, Math.min(40, Math.round(minutes / PX) || 1))

/** How many are lit after this many minutes: never the last one before it is done. */
export const pixelsLit = (minutes: number, total: number): number =>
  Math.max(0, Math.min(pixelCount(total) - 1, Math.floor((minutes / (total || 1)) * pixelCount(total))))
