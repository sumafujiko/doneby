// What a finger or the mouse is on shows it at once (styles/touch.css). `:active` comes late or not at all on a phone, so
// this is done here, for the whole app: nothing tappable can forget it.
const TAPPABLE =
  'button,a[href],summary,select,label,[role="button"],[role="tab"],[role="switch"],.cap[tabindex],.it'
/** A quick tap is seen too. */
const SEEN = 110

export function watchPresses() {
  let on: Element | null = null,
    since = 0
  const off = () => {
    const el = on
    on = null
    if (el) setTimeout(() => el !== on && el.classList.remove('pressed'), SEEN - (performance.now() - since))
  }
  document.addEventListener(
    'pointerdown',
    e => {
      off()
      const el = (e.target as Element).closest?.(TAPPABLE)
      if (!el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return
      on = el
      since = performance.now()
      el.classList.add('pressed')
    },
    { capture: true, passive: true },
  )
  for (const type of ['pointerup', 'pointercancel', 'dragstart'] as const)
    document.addEventListener(type, off, { capture: true, passive: true })
  window.addEventListener('blur', off)
}
