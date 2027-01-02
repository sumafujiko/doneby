// The AI is taught from one text: both prompts and the skill have it, and its examples are read by the app.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const load = <T>(p: string) => import(p) as Promise<T>
const P = await load<typeof import('../src/core/prompt.ts')>('../src/core/prompt.ts')
const H = await load<typeof import('../src/core/share.ts')>('../src/core/share.ts')
const { readCard } = await load<typeof import('../src/core/card.ts')>('../src/core/card.ts')
const { buildSkillMarkdown, buildCopyPasteText } = await load<{
  buildSkillMarkdown: (r: string, v: string) => string
  buildCopyPasteText: (r: string, v: string) => string
}>('../scripts/make-skill.mjs')

const blocks = (t: string) => [...t.matchAll(/```\n([\s\S]*?)```/g)].map(m => m[1])

test('both prompts and the skill know bundles, adding one thing, and making something of one’s own', () => {
  for (const [name, text] of Object.entries({
    plan: P.PLAN_RULES,
    change: P.CHANGE_RULES,
    skill: buildSkillMarkdown(P.PLAN_RULES, '2.x'),
    copied: buildCopyPasteText(P.PLAN_RULES, '2.x'),
  }))
    for (const w of [
      'That makes a bundle',
      'One level only',
      'If I only add one thing',
      'New: Podcast · during Walk',
      'done/by share',
      'tracker: Mood',
      'Never put names of people or places in it',
    ])
      assert.ok(text.includes(w), name + ': ' + w)
  assert.ok(P.makePrompt('x').includes('tracker: Mood'))
})
test('its examples are what the library reads', () => {
  const made = blocks(P.PLAN_RULES).filter(b => H.looksShared(b))
  assert.equal(made.length, 3)
  const got = made.map(b => H.readShared(b))
  assert.deepEqual(
    got.map(r => [r.bad, r.things.length, r.things[0].kind, r.things[0].name]),
    [
      [0, 1, 'activity', 'Planks'],
      [0, 1, 'bundle', 'Walk and listen'],
      [0, 1, 'tracker', 'Mood'],
    ],
  )
})
test('the prompt copied back is no answer; an answer after it is', () => {
  const plan = P.planningPrompt({ modules: [] })
  assert.ok(!H.looksShared(P.answerIn(plan).text), 'its own examples don’t count')
  const more = P.answerIn(plan + '\ndoneby share\ntracker: Sleep')
  assert.ok(more.prompt && H.looksShared(more.text))
  assert.equal(H.readShared(more.text).things.length, 1)
  assert.equal(P.answerIn(P.makePrompt('a mood tracker')).text.includes('Planks'), false)
  assert.deepEqual(P.answerIn('doneby plan · 2026-01-01'), {
    text: 'doneby plan · 2026-01-01',
    prompt: false,
  })
})
test('saved bundles are named in the prompt', () => {
  const t = P.planningPrompt({
    modules: [],
    bundles: [{ name: 'Morning walk', outer: 'Walk', minutes: 45, inside: ['Podcast', 'coffee'] }],
  })
  assert.ok(t.includes('- Morning walk: Walk · 45 min, with Podcast, coffee'))
  assert.ok(!P.planningPrompt({ modules: [] }).includes('My saved bundles'))
})
test('the example of adding one thing is a change card', () => {
  const c = readCard('doneby change · 2026-12-30\nNew: Reading · 60 min · first\nNew: Podcast · during Walk')
  assert.ok(c)
  assert.match(JSON.stringify(c), /Reading/)
  assert.match(JSON.stringify(c), /Podcast/)
})
