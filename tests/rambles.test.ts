// From a ramble to the time it ends. The days are invented. `said` is what somebody rambled, `card` what an AI made of
// it with the text in core/prompt.ts (`good`: a real answer), or what a careless one makes of it: then the app has to see
// what is free time and what is one thing.
import './load.ts'
import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'

const at = (h: number, m = 0) => new Date(2026, 4, 13, h, m).getTime()
mock.timers.enable({ apis: ['Date'], now: at(10) })
const load = <T>(p: string) => import(p) as Promise<T>
const C = await load<typeof import('../src/core/card')>('../src/core/card.ts')
const F = await load<typeof import('../src/core/format')>('../src/core/format.ts')
const X = await load<typeof import('../src/core/exchange')>('../src/core/exchange.ts')
const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const B = await load<typeof import('../src/core/doneBy')>('../src/core/doneBy.ts')
const L = await load<typeof import('../src/core/leisure')>('../src/core/leisure.ts')
const { isOptional } = await load<typeof import('../src/core/kind')>('../src/core/kind.ts')
const { PLAN_RULES } = await load<typeof import('../src/core/prompt')>('../src/core/prompt.ts')
const { S } = await load<typeof import('../src/core/state')>('../src/core/state.ts')
const D = P.LIVE_DATE

beforeEach(() => {
  mock.timers.setTime(at(10))
  S.viewDate = D
  S.screen = 'play'
  S.edit = S.timer = null
  S.set.rest = 0
  S.set.bedtime = '23:30'
  S.day = { date: D, items: [], coffee: [], brief: {}, v3: 1, v4: 1 } as never
  S.days.set(D, S.day!)
})
const paste = (lines: string, head = 'plan') =>
  X.previewImport(
    F.checkFile({ doneby: 2, plan: C.readCard('doneby ' + head + ' · ' + D + '\n' + lines)!.plan }).file!,
    { target: D, mode: 'update' },
  )
type Seen = ReturnType<typeof paste>
/** The task the done-by time is the end of. */
const ends = (p: Seen) => {
  S.day = p.day
  return P.decides()?.t
}
const names = (p: Seen) => p.day.items.map(i => i.t)
const free = (p: Seen) => p.day.items.filter(i => isOptional(i, p.day.blocks)).map(i => i.t)

const DAYS: { id: string; said: string; good?: boolean; card: string; end: string; tasks?: string[] }[] = [
  {
    id: 'the owner’s day, without a word about free time',
    said: 'reading is my main thing, two hours, and then uh dinner, some youtube and gaming',
    card: '- Reading · 2 h · main thing\n- Dinner · open\n- YouTube · 1 h\n- Gaming · 2 h',
    end: 'Reading',
  },
  {
    id: 'the same, as the AI writes it now',
    said: 'reading is my main thing, two hours, and then uh dinner, some youtube and gaming',
    good: true,
    card: '- Reading · 2 h · main thing\n\nFREE TIME\n- Dinner · open\n- YouTube · fills the gap\n- Gaming · fills the gap',
    end: 'Reading',
  },
  {
    id: 'lunch out, then the big one',
    said: 'got up at nine I think, showered, then I went to a burger place and ate there, came home. now my taxes, that’s the big one, maybe an hour and a half, afterwards I’ll cook something and watch a film',
    good: true,
    card: 'Up 09:00 (guess)\n\nMUST-DOS\n✓ Shower · since waking up\n✓ Eat · since Shower · place: Burger place\n- Taxes · 90 min · main thing\n\nFREE TIME\n- Cook · open\n- Film · fills the gap',
    end: 'Taxes',
    tasks: ['Shower', 'Eat', 'Taxes', 'Cook', 'Film'],
  },
  {
    id: 'the same, with the place as a task of its own and nothing marked',
    said: 'got up at nine I think, showered, then I went to a burger place and ate there, came home. now my taxes, that’s the big one, maybe an hour and a half, afterwards I’ll cook something and watch a film',
    card: 'Up 09:00 (guess)\n✓ Shower · since waking up\n✓ Burger place · since Shower\n✓ Eat · during Burger place\n- Taxes · 90 min · main thing\n- Cook dinner · open\n- Watch a film · 2 h',
    end: 'Taxes',
    tasks: ['Shower', 'Eat', 'Taxes', 'Cook dinner', 'Watch a film'],
  },
  {
    id: 'bits of cleaning',
    said: 'this morning I did the dishes and wiped the counters and mopped the floor. so what’s left is study for the exam, like three hours, then the supermarket because there’s no milk, and then just play games till bed',
    good: true,
    card: '✓ Clean the kitchen · finished this morning · steps: dishes, counter, floor\n- Study for exam · 3 h · important (guess)\n- Supermarket · open · note: no milk\n\nFREE TIME\n- Gaming · fills the gap',
    end: 'Supermarket',
    tasks: ['Clean the kitchen', 'Study for exam', 'Supermarket', 'Gaming'],
  },
  {
    id: 'changing his mind while talking',
    said: 'uhm so yeah today is um I need to finish the slides, that’s THE task, no wait first I have to call the landlord, ten minutes, then slides maybe 90 minutes, and uh at six there’s the dentist no sorry at five the dentist, and then pizza and netflix I guess',
    good: true,
    card: 'MUST-DOS\n- Call the landlord · 10 min\n- Finish the slides · 1 h 30 min · main thing\n- Dentist · at 17:00 · important (guess)\n\nFREE TIME\n- Pizza · open\n- Netflix · fills the gap',
    end: 'Finish the slides',
  },
  {
    id: 'the same, nothing marked after the slides: the big one still decides',
    said: 'call the landlord, then slides, THE task, at five the dentist, and then pizza and netflix I guess',
    card: '- Call the landlord · 10 min\n- Finish the slides · 90 min · main thing\n- Dentist · at 17:00 · 30 min\n- Pizza · open\n- Netflix · 2 h',
    end: 'Finish the slides',
  },
  {
    id: 'two tasks, with a chore after lunch',
    said: 'my two tasks today are the cover letter, one hour, and going for a run. After that lunch, then laundry needs doing, then relaxing with a series.',
    card: '- Write the cover letter · 1 h · main thing\n- Run · open · main thing\n- Lunch · open\n- Laundry · open\n- Relaxing with a series · open',
    end: 'Run',
  },
  {
    id: 'the library is only where it happens',
    said: 'I want to go to the library and study there for two hours, main thing. Then meet Robin for ramen at seven, place is called Noodle Corner, then home and chill',
    card: '- Go to the library · open\n- Study · 2 h · place: library · main thing\n- Ramen · at 19:00 · open · with Robin · place: Noodle Corner\n- Chill · open',
    end: 'Study',
    tasks: ['Study', 'Ramen', 'Chill'],
  },
  {
    id: 'what is only told moves nothing',
    said: 'woke up 8:15, had breakfast, went to the park and read there for a bit, that was nice. just now I had lunch. This afternoon I only need to do the report, 2 h. Dinner later.',
    good: true,
    card: 'Up 08:15\n\nMUST-DOS\n✓ Breakfast · since waking up\n✓ Reading · place: Park · since Breakfast\n✓ Lunch · finished just now\n- Report · 2 h\n\nFREE TIME\n- Dinner · open',
    end: 'Report',
  },
  {
    id: 'a day out: several things at one place stay inside it',
    said: 'going to the mall later, buy shoes there and get a haircut there, then eat there too. before that work until about two. evening is free, probably some gaming',
    card: '- Work · until about 14:00 · main thing\n- Mall · open\n- Buy shoes · during Mall\n- Haircut · during Mall\n- Gaming · open',
    end: 'Work',
    tasks: ['Work', 'Mall', 'Buy shoes', 'Haircut', 'Gaming'],
  },
  {
    id: 'chores after dinner',
    said: 'main thing is the presentation, 90 min. then dinner, then I have to take out the trash and pack my bag for tomorrow, and then youtube',
    card: '- Presentation · 90 min · main thing\n- Dinner · open\n- Take out the trash · 5 min\n- Pack my bag · 10 min\n- YouTube · 1 h',
    end: 'Presentation',
  },
  {
    id: 'nobody named a main thing: everything he listed is a task',
    said: 'today: shower, breakfast, tidy up my room, groceries, gym, dinner',
    card: '- Shower · open\n- Breakfast · open\n- Tidy up my room · open\n- Groceries · open\n- Gym · 60 min\n- Dinner · open',
    end: 'Gym',
  },
]
for (const d of DAYS)
  test('a ramble: ' + d.id, () => {
    const p = paste(d.card)
    assert.equal(ends(p), d.end)
    if (d.tasks) assert.deepEqual(names(p).sort(), d.tasks.slice().sort())
  })

test('after the main thing nothing moves done by, and a word of the card says what is optional', () => {
  const p = paste(
    '- Reading · 2 h · main thing\n- Dinner · open · must-do\n- Watch a show · 2 h\n- Film · 2 h · important',
  )
  assert.deepEqual(free(p), ['Watch a show'])
  assert.equal(ends(p), 'Reading')
  // a part of the day says it too
  assert.deepEqual(free(paste('MUST-DOS\n- Reading · 2 h · main thing\n- Dinner · open')), [])
  // before the main thing it is on the way to it
  assert.deepEqual(free(paste('- Lunch · open\n- Reading · 2 h · main thing')), [])
})
test('a task that was on the day before stays what it was', () => {
  const first = paste('- Reading · 2 h\n- Dinner · open')
  S.day = first.day
  S.days.set(D, first.day)
  const p = paste('- Reading · 2 h · main thing\n- Dinner · open\n- Gaming · 1 h')
  assert.deepEqual(free(p), ['Gaming'])
})
test('a change card: what is new after the main thing follows the same rule', () => {
  const first = paste('- Reading · 2 h · main thing')
  S.day = first.day
  S.days.set(D, first.day)
  assert.equal(ends(paste('New: Dinner · open', 'change')), 'Reading')
  assert.equal(ends(paste('New: Pharmacy · 10 min', 'change')), 'Reading')
})
test('one tap picks another last task', () => {
  const p = paste('- Reading · 2 h · main thing\n- Dinner · open\n- Gaming · 2 h'),
    id = (t: string) => p.day.items.find(i => i.t === t)!.id
  B.markAfter(
    p.day,
    id('Dinner'),
    p.day.items.map(i => i.id),
  )
  assert.equal(ends(p), 'Dinner')
  B.markAfter(
    p.day,
    id('Reading'),
    p.day.items.map(i => i.id),
  )
  assert.equal(ends(p), 'Reading')
})

test('only meals, things to watch, games and rest are taken for free time', () => {
  for (const t of [
    'Dinner',
    'YouTube',
    'Gaming',
    'Watch a film',
    'Movie night',
    'Pizza',
    'Play some games',
    'Chill on the sofa',
    'Netflix and chill'.split(' and ')[0],
    'Play chess',
    'Relaxing with a series',
    'ゲーム',
    '晩ご飯',
    '動画を見る',
    'Abendessen',
  ])
    assert.ok(L.isLeisureName(t), t)
  for (const t of [
    'Dishes',
    'Groceries',
    'Dentist',
    'Edit the YouTube video',
    'Watch the lecture',
    'Film the interview',
    'Prepare dinner party',
    'Gym',
    'Walk',
    'Food shopping',
    'Order new glasses',
    'Play rehearsal',
    'Rest of the report',
    'Meal prep',
    'Shower',
  ])
    assert.ok(!L.isLeisureName(t), t)
})

test('a visit and what was done there are one task, and nobody is asked twice', () => {
  const one = (card: string) => {
    const p = paste(card)
    return [names(p), p.joined.map(j => j.place), p.day.items.find(i => i.place)?.place?.t]
  }
  // linked by "during", by the place, and by the place without its article
  assert.deepEqual(one('✓ Burger place · 12:00-12:50\n✓ Eat · during Burger place\n- Report · 1 h'), [
    ['Eat', 'Report'],
    ['Burger place'],
    'Burger place',
  ])
  assert.deepEqual(one('- Went to the Old Diner · open\n- Eat · open · place: old diner')[0], ['Eat'])
  // nothing links them, or they are not about one thing
  assert.deepEqual(one('- Burger place · open\n- Eat · open')[0], ['Burger place', 'Eat'])
  assert.deepEqual(one('- Walk · open\n- Podcast · during Walk')[1], [])
  assert.deepEqual(one('- Gym · 1 h\n- Stretching · during Gym')[1], [])
  assert.deepEqual(one('✓ Burger place · done\n- Eat · place: Burger place · open')[1], [])
  assert.deepEqual(one('- Shower · open\n- Breakfast · open')[1], [])
})
test('the joined task keeps the times of the visit and who came along', () => {
  const it = paste('✓ Burger place · 12:00-12:50 · with Robin\n✓ Eat · during Burger place · note: too much')
    .day.items[0]
  assert.deepEqual([it.t, it.with?.[0].t, it.d, it.parent], ['Eat', 'Robin', 'too much', undefined])
  mock.timers.setTime(at(15))
  const late = paste('✓ Burger place · 12:00-12:50 · with Robin\n✓ Eat · during Burger place').day.items[0]
  assert.deepEqual([late.startAt, late.doneAt], [at(12), at(12, 50)])
})
test('what started "since" the visit starts since the meal', () => {
  mock.timers.setTime(at(15))
  const p = paste(
    '✓ Burger place · 12:00-12:50\n✓ Eat · during Burger place\n✓ Drawing · since Burger place · until 14:00',
  )
  assert.equal(p.day.items.find(i => i.t === 'Drawing')!.startAt, at(12, 50))
})
test('Undo takes them apart again, as they were on the card', () => {
  const p = paste('- Burger place · open\n- Eat · open · place: Burger place\n- Report · 1 h'),
    [j] = p.joined
  assert.equal(j.id, p.day.items.find(i => i.t === 'Eat')!.id)
  j.apart(p.day)
  assert.deepEqual(names(p), ['Burger place', 'Eat', 'Report'])
  assert.ok(p.day.items.some(i => i.id === j.alone))
  assert.equal(new Set(p.day.items.map(i => i.id)).size, 3)
})

test('the text for the AI says both, with an example', () => {
  for (const w of [
    'goes under FREE TIME',
    'Chores, errands and appointments stay must-dos',
    "never decides when I'm done",
    '✓ Eat · place: Burger place',
    'one task with steps',
  ])
    assert.ok(PLAN_RULES.includes(w), w)
})
