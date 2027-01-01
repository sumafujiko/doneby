// Runs inside the page (scripts/holes.mjs puts it there): finds every place where a row of things leaves a hole.
// A hole is what a person sees: a row of boxes that ends, and nothing to its right; a box alone on its row; two columns
// of very different heights; a card that is hollow at its end.
window.findHoles = () => {
  const out = [],
    // the tree needs its free side; charts, calendars and hours show true gaps
    SKIP =
      '#list, .ptree, svg, canvas, #dots, #backdrop, .cap, .row, .mpDays, .hhm, #banner, .invActTree, .lcTree, .spBars, .dsT, ol.tl, .invCell, .invWeek, .ld-ex, [data-gaps], [hidden]',
    // everything is asked many times and nothing changes meanwhile
    keep =
      (fn, m = new WeakMap()) =>
      e => {
        if (!m.has(e)) m.set(e, fn(e))
        return m.get(e)
      },
    rect = keep(e => e.getBoundingClientRect()),
    css = new WeakMap(),
    st = e => css.get(e) || (css.set(e, getComputedStyle(e)), css.get(e)),
    seen = keep(e => {
      const r = rect(e),
        s = st(e)
      return (
        r.width > 3 &&
        r.height > 3 &&
        s.visibility !== 'hidden' &&
        s.display !== 'contents' &&
        +s.opacity > 0.05
      )
    }),
    flows = e => !['absolute', 'fixed'].includes(st(e).position),
    clear = c => c === 'transparent' || /,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c),
    /** Something with an edge or a colour of its own. */
    isBox = keep(e => {
      const s = st(e),
        r = rect(e)
      if (r.width < 14 || r.height < 14) return false
      const sides = ['Top', 'Right', 'Bottom', 'Left'].filter(
        k =>
          parseFloat(s['border' + k + 'Width']) > 0 &&
          s['border' + k + 'Style'] !== 'none' &&
          !clear(s['border' + k + 'Color']),
      ).length
      return sides >= 3 || !clear(s.backgroundColor) || (s.backgroundImage !== 'none' && r.height > 20)
    }),
    /** A tile that only holds a box (a label around a field) counts as one. */
    boxy = e =>
      isBox(e) ||
      (e.children.length === 1 && seen(e.children[0]) && !e.textContent.trim() && isBox(e.children[0])),
    inner = e => {
      const r = rect(e),
        s = st(e)
      return {
        l: r.left + parseFloat(s.paddingLeft) + parseFloat(s.borderLeftWidth),
        // a scrollbar takes its room too
        r: r.left + e.clientLeft + (e.clientWidth || r.width) - parseFloat(s.paddingRight),
        b: r.bottom,
      }
    },
    name = e =>
      e.tagName.toLowerCase() +
      (e.id ? '#' + e.id : '') +
      [...e.classList]
        .slice(0, 3)
        .map(c => '.' + c)
        .join(''),
    path = e => {
      const p = []
      for (let x = e; x && x !== document.body && p.length < 3; x = x.parentElement) {
        p.unshift(name(x))
        if (x.id) break
      }
      return p.join(' > ')
    },
    words = e =>
      (e.textContent || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 28),
    kids = keep(e => {
      const l = []
      for (const k of e.children) {
        if (st(k).display === 'contents') l.push(...kids(k))
        else if (seen(k) && flows(k)) l.push(k)
      }
      return l
    }),
    /** How far the free space reaches to the side of a row, up to the next thing or the edge of what it stands in. */
    free = (p, top, bottom, x, right) => {
      let edge = null
      for (let a = p; a && a !== document.body; a = a.parentElement) {
        if (st(a).display !== 'contents') {
          const i = inner(a)
          edge = right ? i.r : i.l
          for (const k of kids(a)) {
            const r = rect(k)
            if (k.contains(p) && k !== p) continue
            if (r.bottom <= top + 2 || r.top >= bottom - 2) continue
            // the head of a page: its name on the left, what it does at the right edge
            if (right && r.left >= x - 1 && !k.contains(p)) return p.closest('.sh, header') ? 0 : r.left - x
            if (!right && r.right <= x + 1 && !k.contains(p)) return x - r.right
          }
          if (isBox(a) || a.matches('main, .wrap, .box, .tpop-body')) break
          // a column beside another one ends where the column ends
          const up = st(a.parentElement)
          if (up.display === 'grid' && up.gridTemplateColumns.includes(' ')) break
        }
      }
      return edge === null ? 0 : right ? edge - x : x - edge
    },
    lowest = keep(e => {
      let b = rect(e).top
      const walk = x => {
        if (x.tagName === 'DETAILS' && !x.open)
          return void walk(x.querySelector('summary') || document.createElement('i'))
        for (const n of x.childNodes) {
          if (n.nodeType === 3 && n.textContent.trim()) {
            const r = document.createRange()
            r.selectNodeContents(n)
            b = Math.max(b, r.getBoundingClientRect().bottom)
          } else if (n.nodeType === 1 && seen(n)) {
            if (isBox(n) || /^(svg|canvas|img|input|textarea)$/i.test(n.tagName))
              b = Math.max(b, rect(n).bottom)
            else b = Math.max(b, lowest(n))
          }
        }
      }
      walk(e)
      // a column that scrolls by itself ends where it is cut off
      return /auto|scroll/.test(st(e).overflowY) && e.scrollHeight > e.clientHeight
        ? Math.min(b, rect(e).bottom)
        : b
    }),
    say = (kind, e, px, what) => out.push({ kind, at: path(e), px: Math.round(px), what })

  const shown = e => e.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) ?? true
  for (const p of document.body.querySelectorAll('*')) {
    if (p.closest(SKIP) || !p.children.length || !shown(p) || st(p).display === 'inline') continue
    const all = kids(p)
    if (!all.length) continue
    // what stands on a button are its words
    const onButton = p.closest('button, .tile')
    // the rows a person sees
    const rows = []
    for (const k of all) {
      const r = rect(k),
        row = rows.find(
          w => Math.min(w.b, r.bottom) - Math.max(w.t, r.top) > Math.min(w.b - w.t, r.height) * 0.5,
        )
      if (row) {
        row.k.push(k)
        row.t = Math.min(row.t, r.top)
        row.b = Math.max(row.b, r.bottom)
      } else rows.push({ k: [k], t: r.top, b: r.bottom })
    }
    // sections in columns have no rows, only ends
    for (const w of p.matches('.cols') || onButton ? [] : rows) {
      const bx = w.k.filter(boxy)
      if (!bx.length || bx.length < w.k.length) continue
      if (w.b - w.t < 14) continue
      const rs = bx.map(k => rect(k)).sort((a, b) => a.left - b.left),
        L = rs[0].left,
        R = Math.max(...rs.map(r => r.right))
      // what scrolls sideways has no right edge
      if (/auto|scroll/.test(st(p).overflowX) && p.scrollWidth > p.clientWidth + 4) continue
      const right = free(p, w.t, w.b, R, true),
        left = free(p, w.t, w.b, L, false)
      for (let i = 1; i < rs.length; i++)
        if (rs[i].left - rs[i - 1].right > 40 && !p.closest('.ringbox'))
          say('gap in a row', p, rs[i].left - rs[i - 1].right, words(bx[i]))
      if (right <= 32) continue
      // in the middle of a wide page, on purpose: margins
      if (Math.abs(right - left) < 12) continue
      // words with a mark, not a tile
      if (
        bx.length === 1 &&
        !/^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY|LABEL)$/.test(bx[0].tagName) &&
        rows.length === 1
      )
        continue
      say(bx.length > 1 ? 'row ends early' : 'alone on a row', p, right, words(bx.at(-1)))
    }
    // columns side by side
    if (/grid|flex/.test(st(p).display) && p.clientWidth > 540 && st(p).alignItems !== 'center') {
      const cols = {}
      for (const k of all) {
        const r = rect(k)
        if (r.width < 220 || r.width > p.clientWidth * 0.8) continue
        const c = (cols[Math.round(r.left)] ||= { b: 0, k })
        const b = lowest(k)
        if (b > c.b) Object.assign(c, { b, k })
      }
      const l = Object.values(cols)
      // one that stays in view while the other scrolls is no column
      // (the plan beside Focus is a page of its own: a short day is a short page)
      if (
        l.length > 1 &&
        !all.some(k => st(k).position === 'sticky' || k.matches('.planSec')) &&
        !p.querySelector('details[open]')
      ) {
        const b = l.map(c => c.b),
          d = Math.max(...b) - Math.min(...b)
        if (d > 96) say('columns end apart', p, d, words(l.find(c => c.b === Math.min(...b)).k))
      }
    }
    if (
      isBox(p) &&
      p.clientHeight > 130 &&
      st(p).position !== 'fixed' &&
      p.clientWidth < innerWidth &&
      !p.querySelector(':scope > .nothing') &&
      // the Focus card spreads what is in it over its height
      !p.matches('#now, #landing, textarea, .box, #sheet, .tpop, .tpop-body')
    ) {
      const d = rect(p).bottom - lowest(p)
      if (d > 96) say('hollow', p, d, words(p))
    }
  }
  return out
}
