import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BASE_TAB_TITLE, formatTabTitle } from '../src/core/alerts.ts'

const fmt = (ms: number) => {
  const neg = ms < 0
  const s = Math.ceil(Math.abs(ms) / 1000)
  const mm = String(Math.floor(s / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return (neg ? '+' : '') + mm + ':' + ss
}

test('formatTabTitle shows countdown and task for running timer and rest', () => {
  assert.equal(
    formatTabTitle({ kind: 'timer', remMs: (24 * 60 + 43) * 1000, taskTitle: 'Reading', fmt }),
    '24:43 · Reading · doneby',
  )
  assert.equal(
    formatTabTitle({ kind: 'rest', remMs: (4 * 60 + 12) * 1000, taskTitle: 'Reading', fmt }),
    '04:12 · Reading · doneby',
  )
  assert.equal(
    formatTabTitle({ kind: 'timer', remMs: 12000, taskTitle: '   ', fmt }),
    '00:12 · Activity · doneby',
  )
})

test('formatTabTitle restores base title when idle or missing remaining time', () => {
  assert.equal(formatTabTitle({ kind: 'idle', fmt }), BASE_TAB_TITLE)
  assert.equal(formatTabTitle({ kind: 'timer', fmt }), BASE_TAB_TITLE)
  assert.equal(BASE_TAB_TITLE, 'doneby')
})
