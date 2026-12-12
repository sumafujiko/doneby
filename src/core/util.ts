export const $ = (id: string) => document.getElementById(id) as HTMLElement

/** Escape text before it goes into an HTML string. */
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
