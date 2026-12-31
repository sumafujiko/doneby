import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const { cardOf, cleanName, nameProblem, newLink, otherName, pairId, sameCard, sortLinks } =
  (await import('../src/core/friends.ts')) as typeof import('../src/core/friends')

test('a username is read the way it was meant', () => {
  assert.equal(cleanName(' @Ann_1 '), 'ann_1')
  assert.equal(cleanName('ａｎｎ＿１'), 'ann_1')
  assert.equal(nameProblem('ann_1'), '')
  for (const bad of ['', 'ab', 'a'.repeat(21), 'a b', 'ann@example.com', 'アン太郎', 'doneby'])
    assert.ok(nameProblem(bad), bad)
})

test('a card keeps the agreed fields only, each within its limits', () => {
  const c = cardOf({
    name: 'ann_1',
    icon: '<img>',
    theme: 'rain',
    level: 999,
    gold: -3,
    silver: 2.9,
    bronze: '7',
    email: 'ann@example.com',
    tasks: ['x'],
  })
  assert.deepEqual(c, {
    name: 'ann_1',
    icon: '',
    theme: 'rain',
    level: 50,
    bronze: 0,
    silver: 2,
    gold: 0,
    platinum: 0,
  })
  assert.deepEqual(cardOf(null).name, '')
  assert.ok(sameCard(c, cardOf(c)))
  assert.ok(!sameCard(c, { ...c, silver: 3 }))
})

test('a pair has one link, whoever asked, and it sorts into its place', () => {
  assert.equal(pairId('b', 'a'), pairId('a', 'b'))
  const links = [
    newLink('me', 'u1', 'mine', 'zoe'),
    newLink('u2', 'me', 'ben', 'mine'),
    { ...newLink('u3', 'me', 'cat', 'mine'), state: 'friends' as const },
    { ...newLink('me', 'u4', 'mine', 'abe'), state: 'friends' as const },
  ]
  const s = sortLinks(links, 'me')
  assert.deepEqual(
    [s.asking, s.friends, s.asked].map(x => x.map(l => otherName(l, 'me')).join()),
    ['ben', 'abe,cat', 'zoe'],
  )
})
