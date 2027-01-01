/** An element by id. Defaults to the input type so .value/.disabled/.checked type-check; pass a type for others. */
export const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T

/** The first element matching a selector (typed as present: check it where it may be missing). */
export const q = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) =>
  root.querySelector(sel) as T

/** Escape text before it goes into an HTML string. */
const written = new WeakMap<Element, string>()
/** Fill an element, unless this is what it was filled with last time. Nothing else may change what is in it. */
export function setHTML(el: Element, html: string) {
  if (written.get(el) === html && el.childNodes.length) return false
  written.set(el, html)
  el.innerHTML = html
  return true
}
export const esc = (s: unknown) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c =>
      (({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }) as Record<string, string>)[
        c
      ],
  )

/** A new unique item id. */
export const uid = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
