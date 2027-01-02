// Which tip shows when (src/core/tips.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ASKS, TIPS, askFor, tipFor } from '../src/core/tips.ts'

const calm = { screen: 'play', tree: true, open: 0, running: false, daysBefore: 0, tabs: 0 }

test('someone who was here before tips existed is told nothing', () => {
  assert.equal(tipFor({ ...calm, open: 5, daysBefore: 9, tabs: 9 }, undefined), null)
})

test('each tip comes when it first matters, and never twice', () => {
  const at = (now: object, seen = {}) => tipFor({ ...calm, ...now }, seen)
  assert.equal(at({}), null)
  assert.equal(at({ open: 1 }), null)
  assert.equal(at({ open: 2 }), 'doneby')
  assert.equal(at({ open: 2 }, { doneby: 1 }), null)
  assert.equal(at({ screen: 'edit', open: 3 }), 'tree')
  assert.equal(at({ screen: 'edit', open: 3, tree: false }), null)
  assert.equal(at({ tabs: 4 }), 'swipe')
  assert.equal(at({ daysBefore: 1 }), 'history')
  // not in the middle of a task
  assert.equal(at({ daysBefore: 1, running: true }), 'log')
  assert.equal(at({ daysBefore: 1 }, { history: 1 }), 'log')
  assert.equal(at({ daysBefore: 1, screen: 'stats' }), null)
})

test('every tip is one short line', () => {
  for (const line of Object.values(TIPS)) assert.ok(line.length <= 90, line)
})

test('what somebody thinks is asked once, after three days of use, between tasks', () => {
  // in Stats: in Play it would lie over the plan
  const at = (now: object, asked?: Record<string, number>) =>
    askFor({ ...calm, screen: 'stats', ...now }, asked)
  assert.equal(at({ daysBefore: 3, screen: 'play' }), null)
  assert.equal(at({ daysBefore: 2 }), null)
  assert.equal(at({ daysBefore: 3 }), 'think')
  assert.equal(at({ daysBefore: 9 }, { think: 1 }), null)
  assert.equal(at({ daysBefore: 3, running: true }), null)
  assert.equal(at({ daysBefore: 3, screen: 'edit' }), null)
  for (const a of Object.values(ASKS)) assert.ok(a.text.length <= 70, a.text)
})
