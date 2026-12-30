// A task's details (e.g. Book: Example) as fields, in the edit sheet and the list's editor.
import { fieldsFor } from '../core/modules'
import { save } from '../core/store'
import type { Item } from '../core/types'
import { esc } from '../core/util'
import { render } from './render'
import { tx } from './settings/lang'

// module fields (e.g. Book) as inputs; empty clears the value
export function fieldsHTML(it: Item) {
  const v = it.values || {}
  return (
    fieldsFor(it)
      .map(f => {
        const x = v[f.key],
          val = Array.isArray(x) ? x.join(', ') : (x ?? '')
        const inp =
          f.type === 'choice'
            ? '<select data-f="' +
              esc(f.key) +
              '"><option value=""></option>' +
              (f.options || [])
                .map(
                  o =>
                    '<option value="' +
                    esc(o) +
                    '"' +
                    (o === val ? ' selected' : '') +
                    '>' +
                    esc(tx(o)) +
                    '</option>',
                )
                .join('') +
              '</select>'
            : '<input data-f="' +
              esc(f.key) +
              '" data-t="' +
              f.type +
              '"' +
              (f.type === 'number' ? ' type="number" inputmode="decimal"' : '') +
              ' value="' +
              esc(val) +
              '" placeholder="' +
              (f.type === 'tags' ? tx('comma, separated') : '') +
              '">'
        return (
          '<label><span>' +
          esc(f.label) +
          (f.unit ? ' (' + esc(f.unit) + ')' : '') +
          '</span>' +
          inp +
          '</label>'
        )
      })
      .join('') +
    '<button type="button" class="addf">' +
    tx('+ add a detail') +
    '</button>'
  )
}
export function bindFields(host: HTMLElement, it: Item) {
  const flds = host.querySelector<HTMLElement>('.flds')!,
    addF = host.querySelector<HTMLButtonElement>('.addf')!
  flds.querySelectorAll<HTMLInputElement>('[data-f]').forEach(
    el =>
      (el.onchange = () => {
        const k = el.dataset.f!,
          t = el.dataset.t,
          raw = el.value.trim()
        it.values = Object.assign({}, it.values)
        const vals = it.values!
        if (!raw) delete vals[k]
        else
          vals[k] =
            t === 'number' && !isNaN(+raw)
              ? +raw
              : t === 'tags'
                ? raw
                    .split(',')
                    .map(s => s.trim())
                    .filter(Boolean)
                : raw
        if (!Object.keys(vals).length) delete it.values
        save()
        render()
      }),
  )
  addF.onclick = () => {
    const l = document.createElement('label')
    l.innerHTML =
      '<input placeholder="' +
      tx('name, e.g. Book') +
      '" aria-label="' +
      tx('Detail name') +
      '"><input placeholder="' +
      tx('value') +
      '" aria-label="' +
      tx('Detail value') +
      '">'
    addF.before(l)
    const [a, b] = l.querySelectorAll<HTMLInputElement>('input')
    a.focus()
    const commitF = () => {
      const n = a.value.trim(),
        v = b.value.trim()
      if (!n || !v) return
      const k =
        n
          .toLowerCase()
          .replace(/[^a-z0-9]+(.)?/g, (_: string, c?: string) => (c ? c.toUpperCase() : ''))
          .replace(/^[^a-z]+/, '') || n
      it.values = Object.assign({}, it.values, { [k]: v })
      save()
      render()
      flds.innerHTML = fieldsHTML(it)
      bindFields(host, it)
    }
    b.onchange = commitF
  }
}
