// What survives while the AI's app is open, and what a wrong paste looks like (src/core/talk.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AIS, aiLink, firstWords, partOfCard, readTalk } from '../src/core/talk.ts'

const T = Date.UTC(2027, 0, 1, 9)

test('what was written and sent is still there after the phone closed doneby, for the same day', () => {
  const raw = JSON.stringify({ mode: 'plan', text: 'dentist at 3', sent: 'yes', at: T, away: true })
  assert.deepEqual(readTalk(raw, T + 3600_000), {
    mode: 'plan',
    text: 'dentist at 3',
    sent: 'yes',
    edit: false,
    at: T,
    away: true,
  })
  assert.equal(readTalk(raw, T + 9 * 3600_000).sent, '')
})
test('something broken or from an older version starts clean or goes on', () => {
  for (const raw of [null, '', '{', 'null', '5', '[]']) assert.equal(readTalk(raw, T).text, '')
  assert.equal(readTalk('{"mode":"change","text":"later","sent":"yes"}', T).mode, 'change')
  assert.equal(readTalk('{"sent":"maybe","away":"x"}', T).away, undefined)
})
test('the remembered AI is one of those on offer', () => {
  for (const [name, url] of AIS) assert.equal(aiLink(name), url)
  assert.equal(aiLink('https://example.com'), undefined)
  assert.equal(aiLink(undefined), undefined)
})
test('the first words of a wrong text, cut at a word', () => {
  assert.equal(firstWords('  See you\n at six '), 'See you at six')
  assert.equal(
    firstWords('Milk, bread, apples and something nice for dinner'),
    'Milk, bread, apples and something nice…',
  )
})
test('a part of a card is noticed, a whole one is not', () => {
  const head = 'doneby plan · 2027-01-01\n'
  assert.equal(partOfCard(head), 'top')
  assert.equal(partOfCard(head + 'Up 08:00\n\nMorning'), 'top')
  assert.equal(partOfCard(head + '- Breakfast · 20 min\n- Film · 9'), 'cut')
  assert.equal(partOfCard(head + '- Breakfast · 20 min\n- Dentist · at 15:'), 'cut')
  assert.equal(partOfCard(head + '- Breakfast · 20 min\n-'), 'cut')
  assert.equal(partOfCard(head + '- Breakfast · 20 min\n- Film · 90 min'), '')
  assert.equal(partOfCard(head + '- Breakfast · 20 min\n- Film'), '')
  assert.equal(partOfCard(head + '- Breakfast · open\nBed 23:00\n\nTell me what to change.'), '')
  assert.equal(partOfCard('- Breakfast · 9'), '')
})
