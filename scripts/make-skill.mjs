// Build-time generator for the "doneby planner" AI skill ZIP and copy-paste instructions.
// Reads PLAN_RULES directly from src/core/prompt.ts so the skill never drifts from the app.
// Pure ESM JavaScript (no TS imports) so it runs identically on Node 22 (GitHub Actions) and Node 26.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateRawSync } from 'node:zlib'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const promptPath = resolve(root, 'src/core/prompt.ts')
const skillDir = resolve(root, 'public/skill')
const setupMetaPath = resolve(root, 'src/features/setup/skillMeta.ts')

function readPlanRules() {
  const src = readFileSync(promptPath, 'utf8')
  const startMarker = 'export const PLAN_RULES = `'
  const start = src.indexOf(startMarker)
  if (start < 0) throw new Error('Could not find PLAN_RULES in src/core/prompt.ts')
  let i = start + startMarker.length
  let out = ''
  while (i < src.length) {
    const ch = src[i]
    if (ch === '\\' && i + 1 < src.length) {
      out += src[i + 1]
      i += 2
      continue
    }
    if (ch === '`') break
    out += ch
    i++
  }
  return out.replace(/\r\n/g, '\n')
}

const PLAN_RULES = readPlanRules()

export function skillVersionOf(rules) {
  const hash = createHash('sha256').update(rules, 'utf8').digest('hex').slice(0, 6)
  return `2.${hash}`
}

export function buildSkillMarkdown(rules, version) {
  return `---
name: doneby-planner
description: Turn a messy or loose description of a day into a doneby daily plan JSON file after agreeing on the plan in plain words. Use whenever the user says "plan my day", "plan today", "plan tomorrow", "help me plan my day", "make a doneby plan", "update my plan", or asks what time they will be done today.
version: ${version}
---

# doneby planner (v${version})

When the user says **"plan my day"** (or describes what they want to do today or tomorrow), follow the rules below to agree on the plan in plain words first and then output one clean doneby JSON code block.

${rules}

Skill version rule:
- Include \`"skillVersion": "${version}"\` at the top level of the JSON object (right next to \`"doneby": 2\`), so doneby knows which version of these instructions created the plan card.
`
}

export function buildCopyPasteText(rules, version) {
  return `When I say "plan my day" (or "plan today", "plan tomorrow", "update my plan"), follow these instructions to build a doneby plan for me.

${rules}

- Include "skillVersion": "${version}" at the top level of the JSON object (next to "doneby": 2).
`
}

// Minimal, spec-compliant ZIP builder (RFC 1951 deflate + CRC32) with zero external dependencies.
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[i] = c >>> 0
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** Build a deterministic ZIP buffer from [{ name, data: Buffer }]. */
export function buildZip(entries) {
  const locals = []
  const centrals = []
  let offset = 0
  // Fixed DOS timestamp (2026-01-01 00:00:00) so builds are reproducible
  const dosTime = 0
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8')
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8')
    const comp = deflateRawSync(raw, { level: 9 })
    const useDeflate = comp.length < raw.length
    const body = useDeflate ? comp : raw
    const method = useDeflate ? 8 : 0
    const crc = crc32(raw)

    // Local file header (30 bytes + filename)
    const lh = Buffer.alloc(30 + nameBuf.length)
    lh.writeUInt32LE(0x04034b50, 0)
    lh.writeUInt16LE(20, 4) // version needed
    lh.writeUInt16LE(0x0800, 6) // UTF-8 flag
    lh.writeUInt16LE(method, 8)
    lh.writeUInt16LE(dosTime, 10)
    lh.writeUInt16LE(dosDate, 12)
    lh.writeUInt32LE(crc, 14)
    lh.writeUInt32LE(body.length, 18)
    lh.writeUInt32LE(raw.length, 22)
    lh.writeUInt16LE(nameBuf.length, 26)
    lh.writeUInt16LE(0, 28)
    nameBuf.copy(lh, 30)

    // Central directory header (46 bytes + filename)
    const ch = Buffer.alloc(46 + nameBuf.length)
    ch.writeUInt32LE(0x02014b50, 0)
    ch.writeUInt16LE(20, 4) // version made by
    ch.writeUInt16LE(20, 6) // version needed
    ch.writeUInt16LE(0x0800, 8) // UTF-8 flag
    ch.writeUInt16LE(method, 10)
    ch.writeUInt16LE(dosTime, 12)
    ch.writeUInt16LE(dosDate, 14)
    ch.writeUInt32LE(crc, 16)
    ch.writeUInt32LE(body.length, 20)
    ch.writeUInt32LE(raw.length, 24)
    ch.writeUInt16LE(nameBuf.length, 28)
    ch.writeUInt16LE(0, 30)
    ch.writeUInt16LE(0, 32)
    ch.writeUInt16LE(0, 34)
    ch.writeUInt16LE(0, 36)
    ch.writeUInt32LE(0, 38)
    ch.writeUInt32LE(offset, 42)
    nameBuf.copy(ch, 46)

    locals.push(lh, body)
    centrals.push(ch)
    offset += lh.length + body.length
  }

  const centralBuf = Buffer.concat(centrals)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([...locals, centralBuf, eocd])
}

export function generateSkillFiles() {
  const version = skillVersionOf(PLAN_RULES)
  const skillMd = buildSkillMarkdown(PLAN_RULES, version)
  const copyText = buildCopyPasteText(PLAN_RULES, version)
  const zipBuf = buildZip([{ name: 'doneby-planner/SKILL.md', data: skillMd }])

  mkdirSync(skillDir, { recursive: true })
  mkdirSync(dirname(setupMetaPath), { recursive: true })

  writeFileSync(resolve(skillDir, 'doneby-planner.zip'), zipBuf)
  writeFileSync(resolve(skillDir, 'doneby-planner.txt'), copyText, 'utf8')
  writeFileSync(
    resolve(skillDir, 'meta.json'),
    JSON.stringify(
      {
        name: 'doneby planner',
        version,
        zip: 'skill/doneby-planner.zip',
        text: 'skill/doneby-planner.txt',
      },
      null,
      2,
    ) + '\n',
    'utf8',
  )

  const tsOut = `// Generated by scripts/make-skill.mjs from PLAN_RULES (src/core/prompt.ts). Do not edit by hand.
export const SKILL_VERSION = ${JSON.stringify(version)}
export const SKILL_ZIP_URL = './skill/doneby-planner.zip'
export const SKILL_TXT_URL = './skill/doneby-planner.txt'
export const SKILL_INSTRUCTIONS = ${JSON.stringify(copyText)}
`
  writeFileSync(setupMetaPath, tsOut, 'utf8')

  return { version, zipBytes: zipBuf.length }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const info = generateSkillFiles()
  console.log(`Built doneby planner skill v${info.version} (${info.zipBytes} bytes)`)
}
