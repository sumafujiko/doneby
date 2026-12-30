// Tests for scripts/make-skill.mjs (ZIP + copy-paste text from PLAN_RULES) and skill version inspection.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PLAN_RULES } from '../src/core/prompt.ts'

const fsMod: string = 'node:fs'
const zlibMod: string = 'node:zlib'
const skillMod: string = '../scripts/make-skill.mjs'

const { existsSync, readFileSync } = (await import(fsMod)) as {
  existsSync: (p: string) => boolean
  readFileSync: (p: string, enc?: string) => string | Uint8Array
}
const { inflateRawSync } = (await import(zlibMod)) as {
  inflateRawSync: (buf: Uint8Array) => Uint8Array
}
const { buildCopyPasteText, buildSkillMarkdown, buildZip, generateSkillFiles, skillVersionOf } =
  (await import(skillMod)) as {
    buildCopyPasteText: (rules: string, version: string) => string
    buildSkillMarkdown: (rules: string, version: string) => string
    buildZip: (entries: { name: string; data: string | Uint8Array }[]) => Uint8Array
    generateSkillFiles: () => { version: string; zipBytes: number }
    skillVersionOf: (rules: string) => string
  }

const { inspectSkillVersion } =
  (await import('../src/features/setup/version.ts')) as typeof import('../src/features/setup/version')

function u32(b: Uint8Array, off: number) {
  return new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(off, true)
}
function u16(b: Uint8Array, off: number) {
  return new DataView(b.buffer, b.byteOffset, b.byteLength).getUint16(off, true)
}
const dec = new TextDecoder()

test('make-skill builds deterministic version, valid ZIP with SKILL.md, and copy-paste text from PLAN_RULES', () => {
  const info = generateSkillFiles()
  const v = skillVersionOf(PLAN_RULES)
  assert.equal(info.version, v)
  assert.ok(v.startsWith('2.'))

  assert.equal(existsSync('public/skill/doneby-planner.zip'), true)
  assert.equal(existsSync('public/skill/doneby-planner.txt'), true)
  assert.equal(existsSync('public/skill/meta.json'), true)

  const txt = readFileSync('public/skill/doneby-planner.txt', 'utf8') as string
  assert.ok(txt.includes('plan my day'))
  assert.ok(txt.includes(PLAN_RULES))
  assert.ok(txt.includes(`skill: ${v}`))

  // the person never sees JSON, so nothing may ask the AI for it
  assert.deepEqual(txt.match(/.*json.*/gi), PLAN_RULES.match(/.*json.*/gi))
  assert.equal(PLAN_RULES.match(/json/gi)!.length, 1)

  // Verify ZIP local header signature and decompress the SKILL.md entry
  const zip = readFileSync('public/skill/doneby-planner.zip') as Uint8Array
  assert.equal(u32(zip, 0), 0x04034b50)
  const method = u16(zip, 8)
  const compSize = u32(zip, 18)
  const nameLen = u16(zip, 26)
  const extraLen = u16(zip, 28)
  const name = dec.decode(zip.subarray(30, 30 + nameLen))
  assert.equal(name, 'doneby-planner/SKILL.md')
  const payload = zip.subarray(30 + nameLen + extraLen, 30 + nameLen + extraLen + compSize)
  const content = dec.decode(method === 8 ? inflateRawSync(payload) : payload)
  assert.ok(content.includes('name: doneby-planner'))
  assert.ok(content.includes('plan my day'))
  assert.ok(content.includes(PLAN_RULES))
  assert.ok(content.includes(`skill: ${v}`))

  // Verify buildZip round-trip helper
  const custom = buildZip([{ name: 'a.txt', data: 'hello' }])
  assert.equal(u32(custom, 0), 0x04034b50)
  assert.equal(buildSkillMarkdown(PLAN_RULES, v), content)
  assert.equal(buildCopyPasteText(PLAN_RULES, v), txt)
})

test('inspectSkillVersion detects matching, outdated, and missing skillVersion on plan cards', () => {
  const cur = skillVersionOf(PLAN_RULES)
  const fresh = inspectSkillVersion(`{"doneby": 2, "skillVersion": "${cur}", "plan": {"items": []}}`, cur)
  assert.equal(fresh.found, cur)
  assert.equal(fresh.outdated, false)

  const old = inspectSkillVersion(
    'Here is your plan:\n```json\n{"doneby": 2, "skillVersion": "2.000000", "plan": {"items": []}}\n```',
    cur,
  )
  assert.equal(old.found, '2.000000')
  assert.equal(old.outdated, true)

  const plainCard = inspectSkillVersion('doneby plan\n- Read 25m\nskill: 2.000000', cur)
  assert.equal(plainCard.found, '2.000000')
  assert.equal(plainCard.outdated, true)

  const none = inspectSkillVersion('{"doneby": 2, "plan": {"items": []}}', cur)
  assert.equal(none.found, null)
  assert.equal(none.outdated, false)
})
