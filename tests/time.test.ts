// Typed clock times. Run: node --test tests/time.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseClock } from '../src/core/time.ts'

test('parseClock reads the ways people type a time', () => {
  for (const [typed, want] of [
    ['745', '07:45'],
    ['0745', '07:45'],
    ['7:45', '07:45'],
    ['7.45', '07:45'],
    ['7:45pm', '19:45'],
    ['7 pm', '19:00'],
    ['12am', '00:00'],
    ['12:30 PM', '12:30'],
    ['1930', '19:30'],
    ['19h30', '19:30'],
    ['7', '07:00'],
    ['7:5', '07:05'],
    ['24:00', '00:00'],
  ])
    assert.equal(parseClock(typed), want, typed)
})

test('parseClock refuses what is not a time', () => {
  for (const typed of ['', 'soon', '25:00', '7:75', '13pm', '12345', '-3'])
    assert.equal(parseClock(typed), null, typed)
})
