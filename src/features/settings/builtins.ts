// The built-in activities, groups and details in the app's language. They are changed in place, so everything that
// offers or adds one uses the right name; a task already on a plan keeps the name it was added with.
import { COFFEE_FIELDS } from '../../core/coffee'
import { DEF, EXTRAS, STARTER } from '../../core/content'
import { FIELDS, resetBuiltins } from '../../core/modules'
import { STARTER_GROUPS } from '../../core/plans'
import { tx } from './lang'

type Slot = [get: string, set: (text: string) => void]

const slots: Slot[] = []
const add = <T extends object>(o: T, k: keyof T) => {
  if (o[k]) slots.push([String(o[k]), text => ((o as Record<keyof T, unknown>)[k] = text)])
}
for (const d of Object.values(DEF)) {
  add(d, 't')
  add(d, 'd')
  if (d.s) add(d.s, 0)
}
for (const c of [...EXTRAS, ...STARTER, ...STARTER_GROUPS.flatMap(g => g.items)]) {
  add(c, 't')
  add(c, 'd')
}
for (const g of STARTER_GROUPS) add(g, 'name')
for (const f of new Set([...Object.values(FIELDS).flat(), ...COFFEE_FIELDS])) {
  add(f, 'label')
  add(f, 'unit')
}

/** The English names, for the test that each has a translation. */
export const builtinTexts = () => slots.map(s => s[0])

export function localiseBuiltins() {
  for (const [en, set] of slots) set(tx(en))
  resetBuiltins()
}
