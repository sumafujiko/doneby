// The on-screen keyboard. A phone lays it over the page without telling the layout, so what is fixed to the bottom ends
// up under it. `--kb` is how much it covers, `--seen` how much is left, `html.typing` says that it is open.
const OPEN = 120
export function bindKeyboard() {
  const vv = window.visualViewport,
    root = document.documentElement
  if (!vv) return
  let tallest = innerHeight,
    wide = innerWidth
  const paint = () => {
    if (innerWidth !== wide) {
      wide = innerWidth
      tallest = 0
    }
    tallest = Math.max(tallest, innerHeight)
    // zoomed in by two fingers: what is out of sight is not a keyboard
    const covered = vv.scale > 1.01 ? 0 : Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)),
      over = covered > OPEN,
      // older phones make the page itself smaller
      squeezed =
        matchMedia('(pointer: coarse)').matches &&
        !!document.activeElement?.matches('input, textarea, [contenteditable]') &&
        innerHeight < tallest * 0.75
    root.style.setProperty('--kb', (over ? covered : 0) + 'px')
    root.style.setProperty('--seen', Math.round(vv.height) + 'px')
    root.classList.toggle('typing', over || squeezed)
  }
  vv.addEventListener('resize', paint)
  vv.addEventListener('scroll', paint)
  paint()
}
