// Unit tests for Weighted XP Economy, Streaks, Levels & Progression Unlock rules.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TREE_STYLES, TREE_THEMES } from '../src/core/themes.ts'
import {
  BASE_XP,
  CHECK_XP,
  CHECK_XP_CAP,
  FULL_DAY_BONUS,
  RARITY_XP,
  REP_XP,
  STREAK_DAY_CAP,
  STREAK_DAY_XP,
  STYLE_UNLOCK_LEVEL,
  THEME_UNLOCK_LEVEL,
  isFullDayComplete,
  isStyleUnlocked,
  isThemeUnlocked,
  levelFromXP,
  streakBonus,
  styleUnlockLevel,
  themeUnlockLevel,
  totalXP,
  xpForDay,
  xpForItem,
  xpForLevel,
} from '../src/core/xp.ts'

test('xpForItem awards weighted rarity XP, rep bonus, and capped checklist bonus only for done non-draft items', () => {
  assert.deepEqual(RARITY_XP, { routine: 10, steady: 20, keystone: 35, anchor: 60 })
  assert.deepEqual(BASE_XP, { minor: 10, mid: 20, major: 35, xl: 60 })
  assert.equal(REP_XP, 5)
  assert.equal(CHECK_XP, 3)
  assert.equal(CHECK_XP_CAP, 15)

  // Non-done or draft items award 0 XP
  assert.equal(xpForItem({ status: 'todo', w: 'major' }), 0)
  // the rarity picked on the leaf itself counts, as its label says
  assert.equal(xpForItem({ status: 'done', w: 'minor', rar: 'anchor' }), 60)
  assert.equal(xpForItem({ status: 'done', w: 'mid', rar: 'routine' }, 'anchor'), 10)
  assert.equal(xpForItem({ status: 'dropped', w: 'xl', repsDone: 4 }), 0)
  assert.equal(xpForItem({ status: 'done', w: 'xl', draft: true, repsDone: 3 }), 0)

  // Size defaults map to rarity tiers
  assert.equal(xpForItem({ status: 'done', w: 'minor' }), 10)
  assert.equal(xpForItem({ status: 'done', w: 'mid' }), 20)
  assert.equal(xpForItem({ status: 'done', w: 'major' }), 35)
  assert.equal(xpForItem({ status: 'done', w: 'xl' }), 60)

  // Module rarity override wins over leaf size
  assert.equal(xpForItem({ status: 'done', w: 'minor' }, 'anchor'), 60)
  assert.equal(xpForItem({ status: 'done', w: 'major' }, 'routine'), 10)
  assert.equal(xpForItem({ status: 'done', w: 'mid' }, 'invalid-tier'), 20)

  // Reps bonus (+5 each, ignores 0 or negative)
  assert.equal(xpForItem({ status: 'done', w: 'major', repsDone: 3 }), 35 + 15)
  assert.equal(xpForItem({ status: 'done', w: 'mid', repsDone: 0 }), 20)
  assert.equal(xpForItem({ status: 'done', w: 'mid', repsDone: -2 }), 20)

  // Checklist bonus (+3 per completed check, capped at +15 per leaf)
  assert.equal(
    xpForItem({
      status: 'done',
      w: 'mid',
      checks: [
        { t: 'one', ok: true },
        { t: 'two', ok: true },
        { t: 'three', ok: false },
      ],
    }),
    20 + 6,
  )
  assert.equal(
    xpForItem({
      status: 'done',
      w: 'routine' as unknown as 'minor',
      checks: Array.from({ length: 8 }, (_, i) => ({ t: 's' + i, ok: true })),
    }),
    20 + 15,
  )
  assert.equal(
    xpForItem(
      {
        status: 'done',
        w: 'minor',
        repsDone: 2,
        checks: Array.from({ length: 7 }, (_, i) => ({ t: 's' + i, ok: true })),
      },
      'anchor',
    ),
    60 + 10 + 15,
  )
})

test('xpForDay sums completed items, respects module rarity lookup, ignores drafts, and adds +25 full-day bonus', () => {
  assert.equal(FULL_DAY_BONUS, 25)
  assert.equal(xpForDay(null), 0)
  assert.equal(xpForDay({ items: [] }), 0)
  assert.equal(isFullDayComplete({ items: [] }), false)

  // Only dropped or draft items do not qualify for full-day bonus
  const allDroppedOrDraft = {
    items: [
      { id: '1', k: 'c', t: 'a', m: 10, w: 'minor' as const, ic: '', status: 'dropped' as const },
      {
        id: '2',
        k: 'draft',
        t: '',
        m: 15,
        w: 'minor' as const,
        ic: '+',
        status: 'todo' as const,
        draft: true,
      },
    ],
  }
  assert.equal(isFullDayComplete(allDroppedOrDraft), false)
  assert.equal(xpForDay(allDroppedOrDraft), 0)

  // Partial day: no full-day bonus
  const partial = {
    items: [
      { id: '1', k: 'c', t: 'a', m: 10, w: 'minor' as const, ic: '', status: 'done' as const },
      { id: '2', k: 'c', t: 'b', m: 30, w: 'mid' as const, ic: '', status: 'todo' as const },
    ],
  }
  assert.equal(isFullDayComplete(partial), false)
  assert.equal(xpForDay(partial), 10)

  // All non-dropped, non-draft items done: earns +25 full-day bonus and uses module rarity lookup
  const full = {
    items: [
      { id: '1', k: 'deep', t: 'Deep work', m: 10, w: 'minor' as const, ic: '', status: 'done' as const },
      {
        id: '2',
        k: 'read',
        t: 'Read',
        m: 30,
        w: 'major' as const,
        ic: '',
        status: 'done' as const,
        repsDone: 2,
      },
      { id: '3', k: 'c', t: 'c', m: 15, w: 'mid' as const, ic: '', status: 'dropped' as const },
      {
        id: '4',
        k: 'draft',
        t: '',
        m: 15,
        w: 'minor' as const,
        ic: '+',
        status: 'todo' as const,
        draft: true,
      },
    ],
  }
  assert.equal(isFullDayComplete(full), true)
  assert.equal(xpForDay(full), 10 + (35 + 10) + 25)
  assert.equal(
    xpForDay(full, it => (it.k === 'deep' ? 'anchor' : undefined)),
    60 + (35 + 10) + 25,
  )
})

test('streakBonus and totalXP reward consecutive completed days deterministically regardless of input order', () => {
  assert.equal(STREAK_DAY_XP, 15)
  assert.equal(STREAK_DAY_CAP, 60)

  const doneDay = (date: string, w: 'minor' | 'mid' = 'minor') => ({
    date,
    items: [{ id: date, k: 'c', t: 'a', m: 10, w, ic: '', status: 'done' as const }],
  })
  const partialDay = (date: string) => ({
    date,
    items: [
      { id: date + 'a', k: 'c', t: 'a', m: 10, w: 'minor' as const, ic: '', status: 'done' as const },
      { id: date + 'b', k: 'c', t: 'b', m: 10, w: 'minor' as const, ic: '', status: 'todo' as const },
    ],
  })

  // Single day or non-consecutive days earn 0 streak bonus
  assert.equal(streakBonus([doneDay('2026-04-01')]), 0)
  assert.equal(streakBonus([doneDay('2026-04-01'), doneDay('2026-04-03')]), 0)

  // Unsorted 6-day consecutive streak across a month boundary (Apr 28..May 3):
  // day 1: +0, day 2: +15, day 3: +30, day 4: +45, day 5: +60 (cap), day 6: +60 (cap) => 210
  const streak6 = [
    doneDay('2026-05-02'),
    doneDay('2026-04-28'),
    doneDay('2026-05-03'),
    doneDay('2026-04-30'),
    doneDay('2026-05-01'),
    doneDay('2026-04-29'),
  ]
  assert.equal(streakBonus(streak6), 0 + 15 + 30 + 45 + 60 + 60)

  // Duplicate dates do not double-count streak bonus; incomplete day breaks the streak
  const withBreak = [
    doneDay('2026-04-01'),
    doneDay('2026-04-02'),
    doneDay('2026-04-02'),
    partialDay('2026-04-03'),
    doneDay('2026-04-04'),
    doneDay('2026-04-05'),
  ]
  assert.equal(streakBonus(withBreak), 15 + 15)

  // totalXP combines day XP + streak bonus and works with a single-use iterator
  const days = [doneDay('2026-04-01', 'minor'), doneDay('2026-04-02', 'mid'), partialDay('2026-04-03')]
  // Day 1: 10 + 25 = 35; Day 2: 20 + 25 = 45; Day 3: 10; Streak (2 consecutive): +15 => 105
  assert.equal(totalXP(days.values()), 35 + 45 + 10 + 15)
})

test('level thresholds and levelFromXP scale cleanly upward', () => {
  assert.equal(xpForLevel(1), 0)
  assert.equal(xpForLevel(2), 100)
  assert.equal(xpForLevel(3), 250)
  assert.equal(xpForLevel(4), 450)
  assert.equal(xpForLevel(5), 700)
  assert.equal(xpForLevel(6), 1000)
  assert.equal(xpForLevel(7), 1350)

  const lv1 = levelFromXP(0)
  assert.equal(lv1.level, 1)
  assert.equal(lv1.curLevelXp, 0)
  assert.equal(lv1.nextLevelXp, 100)
  assert.equal(lv1.pct, 0)
  assert.ok(lv1.title.length > 0)

  const mid1 = levelFromXP(50)
  assert.equal(mid1.level, 1)
  assert.equal(mid1.pct, 50)

  const lv2 = levelFromXP(100)
  assert.equal(lv2.level, 2)
  assert.equal(lv2.curLevelXp, 100)
  assert.equal(lv2.nextLevelXp, 250)
  assert.equal(lv2.pct, 0)

  const lv4 = levelFromXP(550)
  assert.equal(lv4.level, 4)
  assert.equal(lv4.curLevelXp, 450)
  assert.equal(lv4.nextLevelXp, 700)
  assert.equal(lv4.pct, 40)

  // Negative or NaN XP safely clamps to 0 / Lv 1
  assert.equal(levelFromXP(-50).level, 1)
  assert.equal(levelFromXP(-50).xp, 0)
  assert.equal(levelFromXP(Number.NaN).level, 1)

  // High XP scales cleanly past level 10
  const high = levelFromXP(5000)
  assert.ok(high.level > 10)
  assert.ok(high.xp >= high.curLevelXp && high.xp < high.nextLevelXp)
})

test('architecture and colour skin unlock levels match TREE_STYLES / TREE_THEMES and respect unlockAll', () => {
  assert.deepEqual(STYLE_UNLOCK_LEVEL, {
    default: 1,
    organic: 3,
    mechanical: 5,
  })
  for (const s of TREE_STYLES) {
    assert.equal(s.unlockLevel, styleUnlockLevel(s.id))
  }
  assert.equal(isStyleUnlocked('default', 1, false), true)
  assert.equal(isStyleUnlocked('organic', 2, false), false)
  assert.equal(isStyleUnlocked('organic', 3, false), true)
  assert.equal(isStyleUnlocked('organic', 1, true), true)
  assert.equal(isStyleUnlocked('mechanical', 4, false), false)
  assert.equal(isStyleUnlocked('mechanical', 5, false), true)
  assert.equal(isStyleUnlocked('mechanical', 1, true), true)

  assert.deepEqual(THEME_UNLOCK_LEVEL, {
    terminal: 1,
    oak: 2,
    cedar: 2,
    signal: 3,
    nightfall: 4,
    sakura: 5,
    solaris: 6,
    glitch: 7,
    biolum: 8,
    obsidian: 10,
  })
  for (const t of TREE_THEMES) {
    assert.equal(t.unlockLevel, themeUnlockLevel(t.id))
  }
  assert.equal(isThemeUnlocked('terminal', 1, false), true)
  assert.equal(isThemeUnlocked('oak', 1, false), false)
  assert.equal(isThemeUnlocked('oak', 2, false), true)
  assert.equal(isThemeUnlocked('cedar', 2, false), true)
  assert.equal(isThemeUnlocked('signal', 2, false), false)
  assert.equal(isThemeUnlocked('signal', 3, false), true)
  assert.equal(isThemeUnlocked('nightfall', 4, false), true)
  assert.equal(isThemeUnlocked('sakura', 4, false), false)
  assert.equal(isThemeUnlocked('sakura', 5, false), true)
  assert.equal(isThemeUnlocked('solaris', 6, false), true)
  assert.equal(isThemeUnlocked('glitch', 7, false), true)
  assert.equal(isThemeUnlocked('biolum', 7, false), false)
  assert.equal(isThemeUnlocked('biolum', 8, false), true)
  assert.equal(isThemeUnlocked('obsidian', 9, false), false)
  assert.equal(isThemeUnlocked('obsidian', 10, false), true)
  assert.equal(isThemeUnlocked('obsidian', 1, true), true)
})
