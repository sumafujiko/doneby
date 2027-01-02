// The whole handover: four messy rambles, the card an AI following the instructions writes for each, and the day it
// becomes. Also: a changed card keeps the ticks, and new kinds, fills, blocks and learning work out the times.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const { readCard, writeCard, UNREAD } = await load<typeof import('../src/core/card')>('../src/core/card.ts')
const { checkFile } = await load<typeof import('../src/core/format')>('../src/core/format.ts')
const { applyPlan, dayToPlan } = await load<typeof import('../src/core/apply')>('../src/core/apply.ts')
const M = await load<typeof import('../src/core/modules')>('../src/core/modules.ts')

const date = '2026-12-30',
  at = (t: string) => new Date(date + 'T' + t + ':00').getTime()
const blank = (): Day => ({ date, items: [], gap: 5 }) as unknown as Day
function paste(answer: string, day = blank(), now = '09:00') {
  const card = readCard(answer, { today: date })!
  assert.ok(card, 'reads as a card')
  assert.ok(!card.plan.items.some(i => i.guessed?.includes(UNREAD)), 'every word was understood')
  const r = checkFile({ doneby: 2, plan: card.plan })
  assert.deepEqual(r.notes, [])
  return applyPlan(day, r.file!.plan!, {
    date,
    mods: undefined,
    version: 2,
    happened: true,
    now: at(now),
    mode: 'update',
  } as Parameters<typeof applyPlan>[2]).day
}
const brief = (d: Day) =>
  d.items.map(i =>
    [i.t, i.kind, i.reps ? i.reps + 'x' + i.m : i.kind === 'clock' ? i.m : '', i.block]
      .filter(Boolean)
      .join(' '),
  )

test('ramble 1, a workday', () => {
  // "ok so work 9 to 5, standup at 10, need to finish the report thing, maybe an hour?, lunch somewhere, then gym if I'm
  // not dead, and laundry"
  const d = paste(`Perfect, here you go:
\`\`\`
doneby plan · 2026-12-30
Up 07:30 · Bed 23:00

WORK · done by 17:00
- Standup · at 10:00 · 15 min (guess)
- Report · 60 min (guess) · project: Report
- Lunch · open
- Emails and small things · fills the gap

EVENING
- Gym · open
- Laundry · open · steps: wash, hang
\`\`\`
Tap Copy on the card, open doneby (https://sumafujiko.github.io/doneby/), then tap Paste my plan.`)
  assert.deepEqual(brief(d), [
    'Standup clock 15 Work',
    'Report clock 60 Work',
    'Lunch open Work',
    'Emails and small things fill Work',
    'Gym open Evening',
    'Laundry open Evening',
  ])
  assert.deepEqual(
    d.blocks!.map(b => [b.name, b.by]),
    [
      ['Work', '17:00'],
      ['Evening', undefined],
    ],
  )
  assert.equal(d.items[0].at, at('10:00'))
  assert.deepEqual(
    d.items[5].checks!.map(c => c.t),
    ['wash', 'hang'],
  )
})

test('ramble 2, a free day', () => {
  // "nothing on today, want to read a bit, walk, maybe clean the kitchen, watch something later"
  const d = paste(
    '```\ndoneby plan · 2026-12-30\nBed 23:30 (guess)\n- Reading · 2 x 25 min (guess) · book: Example Book\n- Walk · open\n- Clean the kitchen · open\n- Watch a film · fills the gap\n```',
  )
  assert.deepEqual(
    brief(d),
    ['Reading 2x25', 'Walk open', 'Clean the kitchen open', 'Watch a film fill'].map((x, i) =>
      i ? x : 'Reading clock 2x25',
    ),
  )
  assert.ok(!d.blocks?.length)
})

test('ramble 3, a late start with things already done', () => {
  // "woke up at like 11 lol, had breakfast and showered already, still have to call the bank before 4 and study"
  const d = paste(
    '```\ndoneby plan · 2026-12-30\nUp 11:00\nMUST-DOS · done by 18:00 (guess)\n✓ Breakfast · finished 11:30 (guess)\n✓ Shower · done\n- Call the bank · 15 min (guess) · note: before 16:00\n- Study · 3 x 25 min (guess) · topic: maths\n```',
    blank(),
    '12:30',
  )
  assert.deepEqual(
    d.items.map(i => i.status),
    ['done', 'done', 'todo', 'todo'],
  )
  assert.equal(d.items[0].doneAt, at('11:30'))
  assert.equal(d.items[2].d, 'before 16:00')
  assert.equal(d.blocks![0].by, '18:00')
})

test('ramble 4, dinner plus gaming', () => {
  // "home at 6, need to cook but no food in, dinner like 8ish, then gaming with friends til bed"
  const d = paste(
    '```\ndoneby plan · 2026-12-30\nStart 18:00 · Bed 00:30\n\nMUST-DOS\n- Food shopping · open\n- Cooking · open · dish: pasta\n- Dinner · at 20:00 (guess) · open\n\nFREE TIME\n- Gaming · fills the gap · game: with friends\n```',
  )
  assert.deepEqual(brief(d), [
    'Food shopping open Must-dos',
    'Dinner open Must-dos',
    'Cooking open Must-dos',
    'Gaming fill Free time',
  ])
  // the cooking is part of the dinner, which is eaten at eight
  assert.equal(d.items[2].parent, d.items[1].id)
  assert.equal(d.items[1].at! + d.items[2].lead! * 60_000, at('20:00'))
})

test('a changed card for the same day keeps the ticks', () => {
  const first = '```\ndoneby plan · 2026-12-30\n- Shower · open\n- Taxes · 30 min\n- Walk · open\n```'
  const d = paste(first)
  Object.assign(d.items[1], { status: 'done', doneAt: at('09:30') })
  const id = d.items[1].id
  const again = paste(
    '```\ndoneby plan · 2026-12-30\n- Taxes · 30 min\n- Walk · open\n- Dentist · at 14:00 · 30 min\n```',
    d,
    '10:00',
  )
  assert.deepEqual(
    again.items.map(i => [i.t, i.status]),
    [
      ['Taxes', 'done'],
      ['Walk', 'todo'],
      ['Dentist', 'todo'],
    ],
  )
  assert.equal(again.items[0].id, id)
})

test('kind and block survive a round trip through the file and the card', () => {
  const d = paste(
    '```\ndoneby plan · 2026-12-30\nMUST-DOS · done by 18:00\n- Shower · open\n- Taxes · 30 min\nFREE TIME\n- Gaming · fills the gap\n```',
  )
  const plan = dayToPlan(d, false)
  assert.deepEqual(
    plan.items.map(i => [i.kind, i.block]),
    [
      ['open', 'Must-dos'],
      ['clock', 'Must-dos'],
      ['fill', 'Free time'],
    ],
  )
  const names = (id: string) => M.builtinModules().find(m => m.id === id)?.name
  const back = readCard(writeCard(plan, names))!.plan
  assert.deepEqual(
    back.items.map(i => [i.kind, i.block]),
    plan.items.map(i => [i.kind, i.block]),
  )
  assert.deepEqual(back.blocks, plan.blocks)
})
