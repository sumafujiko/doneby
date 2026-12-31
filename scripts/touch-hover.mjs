// A finger never hovers, but a phone keeps the :hover look on whatever was tapped last, so a button stays lit long after
// the tap. Here every :hover rule is moved into @media (hover: hover), once for all CSS, instead of by hand in each file.
// A PostCSS plugin; PostCSS itself comes with Vite.
const HOVER = /:hover/
const NOT = /:not\([^)]*:hover/

/** Pure: the same selector for a screen without a pointer, or null when it only means hovering. */
export function withoutHover(sel) {
  if (!HOVER.test(sel) || NOT.test(sel)) return sel
  const rest = sel.replace(/:hover\s*,\s*/g, '').replace(/,\s*:hover(?=\s*[,)])/g, '')
  return HOVER.test(rest) ? null : rest
}

export default function touchHover() {
  return {
    postcssPlugin: 'touch-hover',
    Once(root, { AtRule }) {
      const rules = []
      root.walkRules(r => {
        if (HOVER.test(r.selector) && !/keyframes$/.test(r.parent?.name || '')) rules.push(r)
      })
      for (const r of rules) {
        const all = r.selectors,
          hover = all.filter(s => withoutHover(s) !== s),
          stay = all.map(withoutHover).filter(Boolean)
        if (!hover.length) continue
        const at = new AtRule({ name: 'media', params: '(hover: hover)', source: r.source })
        const copy = r.clone()
        copy.selectors = hover
        at.append(copy)
        r.after(at)
        if (stay.length) r.selectors = stay
        else r.remove()
      }
    },
  }
}
