// Magic Edit core logic: builds a concise AI prompt with the current plan JSON, parses the AI's reply,
// merges it safely without touching finished tasks or history, preserves task IDs, and classifies every
// change into Added, Moved, Removed, Length (and other) for the preview before applying.
import { applyPlan, dayToPlan } from './apply'
import { looksLikeCard, readCard } from './card'
import { FORMAT, checkFile, type DonebyFile } from './format'
import { rest, title } from './plan'
import { readText } from './repair'
import { totalMinutes } from './reps'
import { clockOn, hm } from './time'
import type { Day, Item } from './types'

export interface MagicAdded {
  id: string
  name: string
  minutes: number
  start?: string
}

export interface MagicMoved {
  id: string
  name: string
  fromStart?: string
  toStart?: string
  reordered: boolean
}

export interface MagicRemoved {
  id: string
  name: string
}

export interface MagicLength {
  id: string
  name: string
  fromMin: number
  toMin: number
}

export interface MagicOther {
  id: string
  name: string
}

export interface MagicDiff {
  ok: true
  nextDay: Day
  added: MagicAdded[]
  moved: MagicMoved[]
  removed: MagicRemoved[]
  length: MagicLength[]
  other: MagicOther[]
  hasChanges: boolean
}

export interface MagicDiffError {
  ok: false
  error: string
}

export type MagicDiffResult = MagicDiff | MagicDiffError

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T

/** Effective planned duration of a task in minutes (counting sets when present). */
function itemMinutes(it: Item): number {
  return totalMinutes(it, rest(it))
}

/** Longest common subsequence IDs of two arrays — items NOT in the LCS genuinely changed relative order. */
function lcsIds(a: string[], b: string[]): Set<string> {
  const m = a.length,
    n = b.length
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0))
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const keep = new Set<string>()
  let i = 0,
    j = 0
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      keep.add(a[i])
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++
    } else {
      j++
    }
  }
  return keep
}

/** Build the self-contained prompt (change request + compact current plan JSON) to copy or share to any AI. */
export function buildMagicEditPrompt(day: Day, changeText: string, now = Date.now()): string {
  const plan = dayToPlan(day, false)
  const payload = {
    doneby: FORMAT,
    kind: 'plan',
    plan,
  }
  const cleanChange = changeText.trim()
  return [
    'Update my doneby plan for ' + day.date + ' (current time: ' + hm(now) + ').',
    '',
    'What changed:',
    cleanChange || '(adjust my remaining plan)',
    '',
    'Rules:',
    '1. Return ONLY one valid doneby v2 JSON code block (doneby: 2, kind: "plan").',
    '2. Keep every existing task "id" unchanged when editing or moving it.',
    '3. NEVER change, move, or remove tasks with "status": "done" or "status": "dropped".',
    '4. Only change what I asked for; keep all other tasks as they are.',
    '',
    'Current plan JSON:',
    '```json',
    JSON.stringify(payload, null, 2),
    '```',
  ].join('\n')
}

function parseReply(replyText: string): { file: DonebyFile } | { error: string } {
  const raw = replyText.trim()
  if (!raw) return { error: 'There is no plan in this text' }
  if (looksLikeCard(raw)) {
    const card = readCard(raw)
    if (card?.plan) return { file: { doneby: FORMAT, kind: 'plan', plan: card.plan } }
  }
  const parsed = readText(raw)
  if (!parsed.value) {
    return { error: 'There is no plan in this text' }
  }
  const checked = checkFile(parsed.value)
  if (!checked.file?.plan) {
    return { error: checked.notes?.[0]?.text || 'There is no plan in this text' }
  }
  return { file: checked.file }
}

/**
 * Parse an AI reply, merge it safely onto `beforeDay` without touching finished/dropped tasks or history,
 * and summarize what changed (Added, Moved, Removed, Length).
 */
export function diffMagicEdit(
  beforeDay: Day,
  replyText: string,
  opts?: { running?: string; now?: number },
): MagicDiffResult {
  const parsed = parseReply(replyText)
  if ('error' in parsed) return { ok: false, error: parsed.error }
  const file = parsed.file
  const plan = file.plan!

  const { day: merged, changes } = applyPlan(beforeDay, plan, {
    date: beforeDay.date,
    mode: 'update',
    running: opts?.running,
    mods: file.modules,
    version: file.doneby,
    happened: false,
    now: opts?.now,
  })

  // Belt-and-suspenders safety: every already-finished or dropped task from beforeDay stays 100% verbatim.
  const lockedBefore = new Map<string, Item>()
  for (const it of beforeDay.items) {
    if (!it.draft && it.status !== 'todo') lockedBefore.set(it.id, copy(it))
  }
  const nextDay: Day = copy(merged)
  const seenLocked = new Set<string>()
  nextDay.items = nextDay.items.map(it => {
    const locked = lockedBefore.get(it.id)
    if (locked) {
      seenLocked.add(it.id)
      return locked
    }
    return it
  })
  // If any finished/dropped task somehow went missing, re-insert it untouched at the start.
  const missingLocked: Item[] = []
  for (const [id, it] of lockedBefore) {
    if (!seenLocked.has(id)) missingLocked.push(it)
  }
  if (missingLocked.length) nextDay.items = missingLocked.concat(nextDay.items)

  const beforeOpen = beforeDay.items.filter(i => !i.draft && i.status === 'todo')
  const afterOpen = nextDay.items.filter(i => !i.draft && i.status === 'todo')
  const beforeById = new Map(beforeOpen.map(i => [i.id, i]))
  const afterById = new Map(afterOpen.map(i => [i.id, i]))

  const survivingBefore = beforeOpen.map(i => i.id).filter(id => afterById.has(id))
  const survivingAfter = afterOpen.map(i => i.id).filter(id => beforeById.has(id))
  const stableOrder = lcsIds(survivingBefore, survivingAfter)

  const added: MagicAdded[] = []
  const moved: MagicMoved[] = []
  const removed: MagicRemoved[] = []
  const length: MagicLength[] = []
  const other: MagicOther[] = []

  const changeById = new Map(changes.map(c => [c.item.id, c]))

  for (const it of afterOpen) {
    const was = beforeById.get(it.id)
    if (!was) {
      added.push({
        id: it.id,
        name: title(it),
        minutes: itemMinutes(it),
        start: typeof it.at === 'number' ? (clockOn(it.at, beforeDay.date) ?? undefined) : undefined,
      })
      continue
    }
    const fromMin = itemMinutes(was)
    const toMin = itemMinutes(it)
    const lenChanged = fromMin !== toMin
    if (lenChanged) {
      length.push({ id: it.id, name: title(it), fromMin, toMin })
    }
    const fromStart = typeof was.at === 'number' ? (clockOn(was.at, beforeDay.date) ?? undefined) : undefined
    const toStart = typeof it.at === 'number' ? (clockOn(it.at, beforeDay.date) ?? undefined) : undefined
    const timeChanged = fromStart !== toStart
    const reordered = !stableOrder.has(it.id)
    if (timeChanged || reordered) {
      moved.push({
        id: it.id,
        name: title(it),
        fromStart,
        toStart,
        reordered,
      })
    }
    const ch = changeById.get(it.id)
    if (ch?.kind === 'changed' && !lenChanged && !timeChanged && !reordered) {
      other.push({ id: it.id, name: title(it) })
    }
  }

  for (const it of beforeOpen) {
    if (!afterById.has(it.id)) {
      removed.push({ id: it.id, name: title(it) })
    }
  }

  const hasChanges =
    added.length > 0 || moved.length > 0 || removed.length > 0 || length.length > 0 || other.length > 0

  return {
    ok: true,
    nextDay,
    added,
    moved,
    removed,
    length,
    other,
    hasChanges,
  }
}
