// Checks every file in examples/ against the doneby format (src/core/format.ts). Run: npm run check:examples
import { readdirSync, readFileSync } from 'node:fs'
import { checkFile, noteText } from '../src/core/format.ts'

let bad = 0
for (const f of readdirSync(new URL('../examples/', import.meta.url))) {
  if (!f.endsWith('.json')) continue
  const r = checkFile(JSON.parse(readFileSync(new URL('../examples/' + f, import.meta.url), 'utf8')))
  // an example must need no repairs either
  const wrong = r.errors.concat(r.notes.map(noteText))
  console.log((wrong.length ? 'FAIL ' : 'ok   ') + f + (wrong.length ? '\n  - ' + wrong.join('\n  - ') : ''))
  if (wrong.length) bad++
}
// a broken file must be rejected with readable messages
const broken = checkFile({ plan: { items: [{ minutes: 0, size: 'huge' }] } })
console.log(
  broken.ok
    ? 'FAIL broken file accepted'
    : 'ok    broken file rejected: ' + broken.errors.length + ' messages',
)
process.exit(bad || broken.ok ? 1 : 0)
