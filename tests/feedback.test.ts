// The feedback text: what the person typed and four facts about the app, nothing else (src/core/feedback.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { browserName, feedbackText } from '../src/core/feedback.ts'

const app = { version: '0.4 Cedar', screen: 'Play', phone: true, browser: 'Chrome 143, Android' }

test('the text says how it was, in their words, and about the app', () => {
  assert.equal(
    feedbackText('confusing', '  I did not find the timer \n', app),
    'done/by feedback: confusing\n\nI did not find the timer\n\n(0.4 Cedar · Play · phone · Chrome 143, Android)',
  )
  assert.equal(
    feedbackText('good', '', { ...app, phone: false }),
    'done/by feedback: good\n\n(0.4 Cedar · Play · PC · Chrome 143, Android)',
  )
})
test('the browser is a name and a number, without what else its text says', () => {
  const n = (s: string) => browserName('Mozilla/5.0 (' + s)
  assert.equal(
    n(
      'Linux; Android 15; SM-X1) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
    ),
    'Chrome 143, Android',
  )
  assert.equal(
    n(
      'iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1',
    ),
    'Safari 19, iPhone',
  )
  assert.equal(
    n(
      'Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36 Edg/143.0',
    ),
    'Edge 143, Windows',
  )
  assert.equal(n('X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0'), 'Firefox 140, Linux')
  assert.equal(browserName('something'), 'another browser')
})
