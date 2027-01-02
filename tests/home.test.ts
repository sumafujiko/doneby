// Which way to the home screen is offered (src/core/home.ts), and when it is asked (src/core/tips.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { homeWay } from '../src/core/home.ts'
import { askFor } from '../src/core/tips.ts'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1',
  ANDROID = 'Mozilla/5.0 (Linux; Android 15) Firefox/140.0',
  MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1'
const now = (o: object) => ({ installed: false, ua: MAC, touch: false, prompt: false, ...o })

test('the browser’s own prompt first, then pictures, and nothing when it is there already', () => {
  assert.equal(homeWay(now({ prompt: true, ua: ANDROID, touch: true })), 'prompt')
  assert.equal(homeWay(now({ ua: ANDROID, touch: true })), 'menu')
  assert.equal(homeWay(now({ ua: IPHONE, touch: true })), 'iphone')
  // an iPad calls itself a Mac
  assert.equal(homeWay(now({ touch: true })), 'iphone')
  assert.equal(homeWay(now({})), null)
  assert.equal(homeWay(now({ installed: true, prompt: true, ua: IPHONE, touch: true })), null)
})
test('asked once, after the first finished day, on a phone that can', () => {
  const t = { screen: 'play', running: false, daysBefore: 0, dayDone: true, canHome: true }
  assert.equal(askFor(t), 'home')
  assert.equal(askFor({ ...t, dayDone: false }), null)
  assert.equal(askFor({ ...t, dayDone: false, daysBefore: 1 }), 'home')
  assert.equal(askFor({ ...t, canHome: false }), null)
  assert.equal(askFor(t, { home: 1 }), null)
  // both fit: one now, the other on another visit
  assert.equal(askFor({ ...t, daysBefore: 4 }), 'home')
  // what people think is asked in Stats: in Play it would lie over the plan
  assert.equal(askFor({ ...t, daysBefore: 4 }, { home: 1 }), null)
  assert.equal(askFor({ ...t, screen: 'stats', daysBefore: 4 }, { home: 1 }), 'think')
})
