// No holes, on every screen (core/fill.ts has the rules, styles/fill.css the look). Two classes do it, wherever they stand:
//   .fg    a group of tiles, chips, swatches, cards or fields: equal columns, every row full. What is in it says how
//          narrow it may be; --fw sets a least width. A child with .fgAll takes a whole row.
//   .cols  sections in one or more columns that end at the same height. --cw is the least width of a column. A child
//          with .wide goes across all of them, under the others; what is in a child with .colsIn counts as if it stood there itself.
// It is laid out after the page is and before it is painted, so nothing is ever seen moving into place.
import { balance, columnsFor, spans } from '../core/fill'

interface Was {
  w: number
  key: string
  fit?: [number, number]
  at?: string
}
const was = new WeakMap<Element, Was>()
const px = (v: string) => parseFloat(v) || 0
/** What stands in a group; what is in a child with .fgIn or .colsIn counts as if it stood there itself. */
const inside = (el: Element, flat: string): HTMLElement[] =>
  [...el.children].flatMap(c => (c.matches(flat) ? inside(c, flat) : [c as HTMLElement]))
const shown = (el: HTMLElement) => inside(el, '.fgIn').filter(c => c.offsetWidth > 0)
/** In a part of the page that waits (restLater): it is asked once that is laid out. */
const waits = (el: HTMLElement) =>
  !!el.closest('.later') && el.checkVisibility?.({ contentVisibilityAuto: true } as never) === false
const put = (el: HTMLElement, k: string, v: string) => {
  if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v)
}

const keyOf = (kids: HTMLElement[]) => kids.length + '|' + kids.map(k => k.textContent).join('|')
const tilesOf = (kids: HTMLElement[]) => kids.filter(k => !k.matches('.fgAll'))

/** What the widest of a group needs, by its words: on one line, and broken where they can be. */
interface Fit {
  key: string
  fit: [number, number]
}
const fits = new WeakMap<Element, Fit>()
/** The same group drawn again (a screen that is opened a second time) needs no measuring. */
const known = new Map<string, Fit>()
const sameAs = (el: Element, key: string) =>
  [el.id, el.className.replace(/ ?fgTwo/, ''), el.parentElement?.className, innerWidth, key].join('\n')
/**
 * Measures many groups together: all of them are made narrow, then all are read. One after the other the browser would
 * lay out the whole page again for each of them.
 */
function measure(groups: HTMLElement[]) {
  const all = groups.flatMap(el => {
    const kids = shown(el)
    if (!kids.length || !el.clientWidth) return []
    const key = keyOf(kids)
    if (was.get(el)?.key === key && was.get(el)!.fit) return []
    const had = known.get(sameAs(el, key))
    if (had) {
      fits.set(el, had)
      return []
    }
    return [{ el, key, tiles: tilesOf(kids), least: px(getComputedStyle(el).getPropertyValue('--fw')) }]
  })
  const need = (cls: string, of: typeof all) => {
    of.forEach(g => g.el.classList.add(cls))
    const n = of.map(g => Math.max(0, ...g.tiles.map(k => k.offsetWidth)))
    of.forEach(g => g.el.classList.remove(cls))
    return n
  }
  if (!all.length) return
  const word = need('fgWord', all),
    free = all.filter(g => !g.least),
    line = need('fgLine', free)
  all.forEach((g, i) => {
    const n = free.indexOf(g),
      w = Math.max(g.least, word[i])
    const f: Fit = { key: g.key, fit: n < 0 ? [w, w] : [line[n], Math.max(word[i], line[n] * 0.56)] }
    fits.set(g.el, f)
    if (known.size > 300) known.clear()
    known.set(sameAs(g.el, g.key), f)
  })
}

/** Works out the columns of a group, and hands back what has to be written for them. */
function layGroup(el: HTMLElement): (() => void) | undefined {
  const kids = shown(el),
    w = el.clientWidth
  if (!kids.length || !w) return
  const had = was.get(el),
    key = keyOf(kids)
  if (had && had.w === w && had.key === key && kids.every(k => k.style.gridColumn || k.matches('.fgAll')))
    return
  let fit = had?.key === key ? had.fit : undefined
  if (!fit) {
    if (fits.get(el)?.key !== key) measure([el])
    fit = fits.get(el)?.fit
    if (!fit) return
  }
  const css = getComputedStyle(el),
    gap = px(css.columnGap),
    room = w - px(css.paddingLeft) - px(css.paddingRight)
  was.set(el, { w, key, fit })
  const many = (x: number) => Math.max(1, Math.floor((room + gap) / (Math.ceil(x) + gap))),
    parts: HTMLElement[][] = [[]]
  for (const k of kids) {
    if (k.matches('.fgAll')) parts.push([])
    else parts.at(-1)!.push(k)
  }
  const groups = parts.filter(p => p.length),
    cols = columnsFor(
      groups.map(p => p.length),
      many(fit[0]),
      many(fit[1]),
    )
  const two = cols > many(fit[0])
  return () => {
    put(el, '--fc', String(cols))
    el.classList.toggle('fgTwo', two)
    for (const p of groups) {
      const s = spans(p.length, cols)
      p.forEach((k, i) => (k.style.gridColumn = 'span ' + s[i]))
    }
  }
}

/** The grid the sections stand on is this fine. */
const STEP = 4
const sections = (el: Element) => inside(el, '.colsIn')
function layCols(el: HTMLElement) {
  const kids = sections(el).filter(k => k.offsetWidth > 0),
    w = el.clientWidth
  if (!kids.length || !w) return
  const css = getComputedStyle(el),
    gap = px(css.getPropertyValue('--cgap')) || 24,
    between = px(css.columnGap),
    fit = Math.max(
      1,
      Math.min(
        kids.length,
        Math.floor((w + between) / ((px(css.getPropertyValue('--cw')) || 380) + between)),
        3,
      ),
    ),
    wide = kids.map(k => k.matches('.wide')),
    had = was.get(el),
    key = kids.length + '|' + fit + '|' + w
  for (const k of kids) {
    if (k.style.minHeight) k.style.minHeight = ''
    if (fit === 1) k.style.gridArea = ''
  }
  const columns = (n: number) => {
    put(el, '--cc', String(n))
    el.classList.toggle('one', n === 1)
  }
  if (fit === 1) {
    columns(1)
    return void was.set(el, { w, key: '' })
  }
  /** As wide as it will be, before it is measured. */
  const heights = (cols: number) => {
    columns(cols)
    kids.forEach((k, i) => (k.style.gridArea = wide[i] ? 'auto / 1 / auto / -1' : 'auto / 1 / auto / auto'))
    return kids.map(k => k.offsetHeight)
  }
  const shareOut = (cols: number) => {
    const h = heights(cols),
      at = kids.map(() => -1),
      grow = kids.map(() => 0)
    const own = kids.flatMap((_, i) => (wide[i] ? [] : [i])),
      b = balance(
        own.map(i => h[i]),
        cols,
        gap,
      )
    own.forEach((i, j) => {
      at[i] = b.at[j]
      grow[i] = b.grow[j]
    })
    return { cols, h, at, grow, apart: b.apart }
  }
  let best: { cols: number; h: number[]; at: number[]; grow: number[] }
  // what opens or closes moves nothing to another column
  if (had?.key === key && had.at && opened(el)) {
    const { cols, at } = JSON.parse(had.at) as { cols: number; at: number[] }
    best = { cols, at, h: heights(cols), grow: kids.map(() => 0) }
  } else {
    // as many columns as fit, or fewer where only those end together
    const all = []
    for (let n = fit; n > 1; n--) {
      all.push(shareOut(n))
      if (all.at(-1)!.apart < 8) break
    }
    let least = all.reduce((a, b) => (b.apart < a.apart ? b : a))
    // two that can't end together stand better under each other
    if (least.apart > APART) {
      for (const k of kids) k.style.gridArea = ''
      columns(1)
      return void was.set(el, { w, key: '' })
    }
    best = least
    columns(best.cols)
  }
  const { cols, h, at, grow } = best
  was.set(el, { w, key, at: JSON.stringify({ cols, at }) })
  const y = Array<number>(cols).fill(0)
  // those as wide as all of them come under the others
  const order = [...kids.keys()].sort((a, b) => +wide[a] - +wide[b] || a - b)
  order.forEach(i => {
    const k = kids[i],
      all = at[i] < 0,
      top = all ? Math.max(...y) : y[at[i]],
      more = grow[i],
      n = Math.ceil((h[i] + more + gap) / STEP)
    k.style.gridArea =
      top + 1 + ' / ' + (all ? '1' : at[i] + 1) + ' / span ' + n + ' / ' + (all ? '-1' : 'span 1')
    if (more > 1) k.style.minHeight = Math.round(h[i] + more) + 'px'
    if (all) y.fill(top + n)
    else y[at[i]] = top + n
  })
}
/** Something in it was opened by hand: what stands around it stays where it is. */
const opened = (el: HTMLElement) => !!el.querySelector('details[open]')

const SEL = '.fg, .cols'
/** Columns that end further apart than this (px) leave a hole. */
const APART = 96
let size: ResizeObserver | null = null
const seen = new WeakSet<Element>()
/** The sections of columns change their height by themselves (something in them opens). */
const watchKids = (el: Element) => {
  if (!el.matches('.cols')) return
  for (const k of sections(el))
    if (!seen.has(k)) {
      seen.add(k)
      size!.observe(k)
    }
}
const watch = (el: Element) => {
  // asked again, it answers again: before the next picture
  size!.unobserve(el)
  size!.observe(el)
  watchKids(el)
}
const groupsIn = (n: ParentNode & Node) => [
  ...(n instanceof Element && n.matches(SEL) ? [n] : []),
  ...n.querySelectorAll(SEL),
]
/** The outer ones first, as they say how wide the others are; then again those that got another height by it. */
function layAll(list: Iterable<Element>) {
  const all = new Set<HTMLElement>()
  for (const el of list) {
    for (let c = el.closest<HTMLElement>('.cols'); c; c = c.parentElement?.closest('.cols') ?? null)
      all.add(c)
    all.add(el as HTMLElement)
    if (el.matches('.cols')) el.querySelectorAll<HTMLElement>(SEL).forEach(g => all.add(g))
  }
  const order = [...all].filter(el => !waits(el)).sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1))
  const groups = order.filter(el => el.matches('.fg')),
    cols = order.filter(el => !el.matches('.fg'))
  cols.forEach(layCols)
  measure(groups)
  // first all that is read, then all that is written; a group inside another one is asked again by its new width
  for (const write of groups.map(layGroup)) write?.()
  for (const el of cols.reverse()) if (el.querySelector(SEL)) layCols(el)
}
const LATER = 'later'
const idle = (fn: () => void) =>
  'requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200)
/**
 * A long page that is opened for the first time, in one column: what is below the screen is laid out right after it has
 * been seen, one section at a time, or at once when somebody scrolls (styles/fill.css). In more columns all sections are
 * needed to say where each of them stands. `least` is the height (px) of the lowest section: so many of them as could be
 * on the screen don't wait. Nothing may be measured between drawing the page and this.
 */
export function restLater(el: HTMLElement, least: number) {
  // (innerHeight would lay out the whole page to answer)
  const all = sections(el).slice(Math.ceil(screen.height / least))
  for (const k of all) k.classList.add(LATER)
  const next = () => {
    all.shift()?.classList.remove(LATER)
    if (all.length) idle(next)
  }
  const now = () => all.splice(0).forEach(k => k.classList.remove(LATER))
  addEventListener('scroll', now, { once: true, passive: true })
  requestAnimationFrame(() => setTimeout(() => idle(next)))
}

/** Right now, for who wants to measure what stands around it (a sheet that grows in). */
export const fillNow = (root: ParentNode & Node) => layAll(groupsIn(root))

export function watchFill() {
  size = new ResizeObserver(list => {
    const all = new Set<HTMLElement>()
    for (const e of list) {
      const t = e.target as HTMLElement
      if (t.matches(SEL)) all.add(t)
      const cols = t.parentElement?.closest<HTMLElement>('.cols')
      if (cols) all.add(cols)
    }
    layAll([...all].filter(el => el.isConnected))
  })
  new MutationObserver(list => {
    const all = new Set<Element>()
    for (const m of list) {
      const t = m.target as Element
      if (t.nodeType === 1) {
        const g = t.closest(SEL)
        if (g) all.add(g)
      }
      for (const n of m.addedNodes) if (n.nodeType === 1) for (const g of groupsIn(n as Element)) all.add(g)
    }
    all.forEach(watch)
  }).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['hidden'],
  })
  groupsIn(document.body).forEach(watch)
  // other letters, other widths: only for the groups that are written in them
  document.fonts?.addEventListener?.('loadingdone', e => {
    const faces = e.fontfaces.map(f => f.family.replace(/["']/g, '') + f.weight),
      uses = (el: Element) => {
        const c = getComputedStyle(el)
        return faces.includes(c.fontFamily.split(',')[0].replace(/["']/g, '') + c.fontWeight)
      }
    known.clear()
    for (const g of groupsIn(document.body)) {
      if (g.matches('.fg') && ![...g.querySelectorAll('*')].some(uses)) continue
      was.delete(g)
      fits.delete(g)
      watch(g)
    }
  })
}
