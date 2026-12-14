// Unit tests for XP, Levels & Unlockable Theme rules.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BASE_XP,
  FULL_DAY_BONUS,
  REP_XP,
  isFullDayComplete,
  isThemeUnlocked,
  levelFromXP,
  themeUnlockLevel,
  totalXP,
  xpForDay,
  xpForItem,
  xpForLevel,
} from '../src/core/xp.ts'

test('xpForItem awards base XP by size/rarity only when done, plus rep bonus', () => {
  assert.equal(BASE_XP.minor, 10)
  assert.equal(BASE_XP.mid, 20)
  assert.equal(BASE_XP.major, 35)
  assert.equal(BASE_XP.xl, 50)
  assert.equal(REP_XP, 5)

  assert.equal(xpForItem({ status: 'todo', w: 'major' }), 0)
  assert.equal(xpForItem({ status: 'dropped', w: 'xl', repsDone: 4 }), 0)
  assert.equal(xpForItem({ status: 'done', w: 'minor' }), 10)
  assert.equal(xpForItem({ status: 'done', w: 'mid' }), 20)
  assert.equal(xpForItem({ status: 'done', w: 'major' }), 35)
  assert.equal(xpForItem({ status: 'done', w: 'xl' }), 50)
  assert.equal(xpForItem({ status: 'done', w: 'major', repsDone: 3 }), 35 + 15)
  assert.equal(xpForItem({ status: 'done', w: 'mid', repsDone: 0 }), 20)
  assert.equal(xpForItem({ status: 'done', w: 'mid', repsDone: -2 }), 20)
})

test('xpForDay sums completed items and adds full-day bonus when all non-dropped items are done', () => {
  assert.equal(FULL_DAY_BONUS, 15)
  assert.equal(xpForDay(null), 0)
  assert.equal(xpForDay({ items: [] }), 0)
  assert.equal(isFullDayComplete({ items: [] }), false)

  // Only dropped items does not qualify for full-day bonus
  const allDropped = {
    items: [{ id: '1', k: 'c', t: 'a', m: 10, w: 'minor' as const, ic: '', status: 'dropped' as const }],
  }
  assert.equal(isFullDayComplete(allDropped), false)
  assert.equal(xpForDay(allDropped), 0)

  // Partial day: no full-day bonus
  const partial = {
    items: [
      { id: '1', k: 'c', t: 'a', m: 10, w: 'minor' as const, ic: '', status: 'done' as const },
      { id: '2', k: 'c', t: 'b', m: 30, w: 'mid' as const, ic: '', status: 'todo' as const },
    ],
  }
  assert.equal(isFullDayComplete(partial), false)
  assert.equal(xpForDay(partial), 10)

  // All non-dropped done (with one dropped): earns full-day bonus
  const full = {
    items: [
      { id: '1', k: 'c', t: 'a', m: 10, w: 'minor' as const, ic: '', status: 'done' as const },
      { id: '2', k: 'c', t: 'b', m: 30, w: 'major' as const, ic: '', status: 'done' as const, repsDone: 2 },
      { id: '3', k: 'c', t: 'c', m: 15, w: 'mid' as const, ic: '', status: 'dropped' as const },
    ],
  }
  assert.equal(isFullDayComplete(full), true)
  assert.equal(xpForDay(full), 10 + (35 + 10) + 15)
})

test('totalXP aggregates across multiple saved days deterministically', () => {
  const days = [
    {
      items: [
        { id: '1', k: 'c', t: 'a', m: 10, w: 'minor' as const, ic: '', status: 'done' as const },
        { id: '2', k: 'c', t: 'b', m: 20, w: 'mid' as const, ic: '', status: 'done' as const },
      ],
    },
    null,
    {
      items: [
        { id: '3', k: 'c', t: 'c', m: 60, w: 'xl' as const, ic: '', status: 'done' as const },
        { id: '4', k: 'c', t: 'd', m: 10, w: 'minor' as const, ic: '', status: 'todo' as const },
      ],
    },
  ]
  // Day 1: 10 + 20 + 15 = 45; Day 3: 50
  assert.equal(totalXP(days), 95)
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

  const lv6 = levelFromXP(1000)
  assert.equal(lv6.level, 6)
  assert.equal(lv6.curLevelXp, 1000)
  assert.equal(lv6.nextLevelXp, 1350)

  // Negative or NaN XP safely clamps to 0 / Lv 1
  assert.equal(levelFromXP(-50).level, 1)
  assert.equal(levelFromXP(-50).xp, 0)
  assert.equal(levelFromXP(Number.NaN).level, 1)

  // High XP scales cleanly past level 10
  const high = levelFromXP(5000)
  assert.ok(high.level > 10)
  assert.ok(high.xp >= high.curLevelXp && high.xp < high.nextLevelXp)
})

test('isThemeUnlocked keeps all 7 base skins unlocked at Lv 1 and gates bonus skins with unlockAll override', () => {
  const baseSkins = ['terminal', 'oak', 'sakura', 'glitch', 'cedar', 'signal', 'nightfall'] as const
  for (const id of baseSkins) {
    assert.equal(themeUnlockLevel(id), 1)
    assert.equal(isThemeUnlocked(id, 1, false), true)
    assert.equal(isThemeUnlocked(id, 0, false), true)
  }

  assert.equal(themeUnlockLevel('solaris'), 2)
  assert.equal(isThemeUnlocked('solaris', 1, false), false)
  assert.equal(isThemeUnlocked('solaris', 2, false), true)
  assert.equal(isThemeUnlocked('solaris', 1, true), true)

  assert.equal(themeUnlockLevel('biolum'), 4)
  assert.equal(isThemeUnlocked('biolum', 3, false), false)
  assert.equal(isThemeUnlocked('biolum', 4, false), true)
  assert.equal(isThemeUnlocked('biolum', 1, true), true)

  assert.equal(themeUnlockLevel('obsidian'), 6)
  assert.equal(isThemeUnlocked('obsidian', 5, false), false)
  assert.equal(isThemeUnlocked('obsidian', 6, false), true)
  assert.equal(isThemeUnlocked('obsidian', 1, true), true)
})
