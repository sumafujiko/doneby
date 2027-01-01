// The plan card: plain text an AI writes and the app reads. It forgives slips and never turns a card away.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const load = <T>(p: string) => import(p) as Promise<T>
const C = await load<typeof import('../src/core/card')>('../src/core/card.ts')
const F = await load<typeof import('../src/core/format')>('../src/core/format.ts')
const read = (t: string) => C.readCard(t, { today: '2026-12-30' })!
const row = (t: string) => read('doneby plan\n' + t).plan.items[0]

const CARD = `doneby plan · 2026-12-30
Up 09:00 · Bed 23:30

MUST-DOS · done by 18:00
✓ Breakfast · finished 09:40
- Shower · open
- Reading · 2 x 25 min · book: Example Book
- Dentist · at 14:00 · 45 min (guess)

FREE TIME
- Gaming · fills the gap`

test('the card from the instructions reads completely', () => {
  const p = read(CARD).plan
  assert.deepEqual([p.date, p.wake, p.bed], ['2026-12-30', '09:00', '23:30'])
  assert.deepEqual(p.blocks, [
    { name: 'Must-dos', role: 'must', by: '18:00' },
    { name: 'Free time', role: 'free' },
  ])
  assert.deepEqual(p.items, [
    { status: 'done', name: 'Breakfast', doneAt: '09:40', module: 'brk', block: 'Must-dos' },
    { name: 'Shower', kind: 'open', module: 'shower', block: 'Must-dos' },
    {
      name: 'Reading',
      reps: 2,
      minutes: 25,
      values: { book: 'Example Book' },
      module: 'read',
      block: 'Must-dos',
    },
    { name: 'Dentist', start: '14:00', minutes: 45, kind: 'clock', guessed: ['minutes'], block: 'Must-dos' },
    { name: 'Gaming', kind: 'fill', module: 'games', block: 'Free time', priority: 'routine' },
  ])
  assert.ok(F.checkFile({ doneby: 2, plan: p }).ok)
})

test('AI slips: words around it, bold, other bullets and dashes, 2pm, no box', () => {
  const p = read(`Great, here's your card! 😊

**doneby plan – 2026-12-30**
**Up:** 9am — **Bed:** 11:30 pm

### Must-dos (done by 6pm)
* ✅ **Breakfast** — finished around 9:40
* **Shower** — open
• Reading – 2 × 25 minutes – book: “Example Book”
1. Dentist at 2pm (45 min)
[ ] Laundry

### Free time:
– Gaming | fill the gap

Now tap Copy on the card, open doneby and tap Paste my plan. Enjoy your day!`).plan
  assert.deepEqual([p.date, p.wake, p.bed], ['2026-12-30', '09:00', '23:30'])
  assert.deepEqual(p.blocks, [
    { name: 'Must-dos', role: 'must', by: '18:00' },
    { name: 'Free time', role: 'free' },
  ])
  assert.deepEqual(
    p.items.map(i => [i.name, i.status, i.kind, i.start, i.reps, i.minutes, i.doneAt]),
    [
      ['Breakfast', 'done', undefined, undefined, undefined, undefined, '09:40'],
      ['Shower', undefined, 'open', undefined, undefined, undefined, undefined],
      ['Reading', undefined, undefined, undefined, 2, 25, undefined],
      ['Dentist', undefined, 'clock', '14:00', undefined, 45, undefined],
      ['Laundry', undefined, 'open', undefined, undefined, undefined, undefined],
      ['Gaming', undefined, 'fill', undefined, undefined, 30, undefined].map((x, i) =>
        i === 5 ? undefined : x,
      ),
    ],
  )
  assert.equal(p.items[2].values!.book, 'Example Book')
})

test('Japanese and German cards', () => {
  const ja = read(`doneby プラン ・ 2026年12月30日
起床 9時 ・ 就寝 23時30分

やること ・ 18時まで
✓ 朝食 ・ 9時40分終了
・シャワー ・ 未定
・読書 ・ 25分×2 ・ 本：サンプルの本
・歯医者 ・ 午後2時 ・ 45分（推測）
自由時間
・ゲーム ・ 空き時間`).plan
  assert.deepEqual([ja.date, ja.wake, ja.bed], ['2026-12-30', '09:00', '23:30'])
  assert.deepEqual(
    ja.blocks!.map(b => [b.name, b.role, b.by]),
    [
      ['やること', 'must', '18:00'],
      ['自由時間', 'free', undefined],
    ],
  )
  assert.deepEqual(
    ja.items.map(i => [i.name, i.module, i.kind, i.start, i.reps, i.minutes]),
    [
      ['朝食', 'brk', undefined, undefined, undefined, undefined],
      ['シャワー', 'shower', 'open', undefined, undefined, undefined],
      ['読書', 'read', undefined, undefined, 2, 25],
      ['歯医者', undefined, 'clock', '14:00', undefined, 45],
      ['ゲーム', 'games', 'fill', undefined, undefined, undefined],
    ],
  )
  const de = read(`doneby Plan · 30.12.2026
Auf 9 Uhr · Bett 23:30 Uhr
PFLICHT · fertig bis 18 Uhr
- Duschen · offen
- Lesen · 2 x 25 Min · Buch: Beispiel
- Zahnarzt · um 14 Uhr · 1 Std 30 Min (geschätzt)
FREIZEIT
- Zocken · füllt die Lücke`).plan
  assert.deepEqual([de.date, de.wake, de.bed, de.blocks![0].by], ['2026-12-30', '09:00', '23:30', '18:00'])
  assert.deepEqual(
    de.items.map(i => [i.name, i.module, i.kind, i.start, i.minutes]),
    [
      ['Duschen', 'shower', 'open', undefined, undefined],
      ['Lesen', 'read', undefined, undefined, 25],
      ['Zahnarzt', undefined, 'clock', '14:00', 90],
      ['Zocken', 'games', 'fill', undefined, undefined],
    ],
  )
  assert.deepEqual(de.items[2].guessed, ['minutes'])
})

test('one line at a time', () => {
  const is = (line: string, want: object) => {
    const got = row(line) as unknown as Record<string, unknown>
    for (const [k, v] of Object.entries(want)) assert.deepEqual(got[k], v, line + ' → ' + k)
  }
  is('- Call mum 15 min', { name: 'Call mum', minutes: 15, kind: 'clock' })
  is('- 14:00 Dentist', { name: 'Dentist', start: '14:00' })
  is('- Meeting · 14:00–15:30', { start: '14:00', minutes: 90 })
  is('- Meeting from 2 to 3pm', { name: 'Meeting', start: '14:00', minutes: 60 })
  is('- Anki · 12/50 cards · 20 min', { goal: 50, count: 12, unit: 'cards', minutes: 20, type: 'counter' })
  is('- Reading · 1 of 2 done · 25 min', { reps: 2, setsDone: 1, minutes: 25 })
  is('- Cooking · open (usually 50 min)', { kind: 'open', minutes: 50, module: 'cooking' })
  is('- Rock & roll, with Sam', { name: 'Rock & roll', with: ['Sam'] })
  is('- Buy: milk, eggs', { name: 'Buy: milk, eggs' })
  is('- 🦷 Dentist · 1.5 hours', { icon: '🦷', minutes: 90 })
  is('- Shopping · steps: milk, eggs', { checks: [{ text: 'milk' }, { text: 'eggs' }] })
  is('- Shopping · open\n  - milk\n  ✓ eggs', { checks: [{ text: 'milk' }, { text: 'eggs', done: true }] })
  is('✗ Gym · skipped', { status: 'dropped' })
  is('~~Gym~~', { status: 'done', name: 'Gym' })
  is('- Nap · rest of the day', { kind: 'fill' })
})

test('what it can’t read becomes a task to check, never a refusal', () => {
  const it = row('- Taxes · when the moon is right · 30 min')
  assert.deepEqual([it.name, it.minutes, it.description], ['Taxes', 30, 'when the moon is right'])
  assert.ok(it.guessed!.includes(C.UNREAD))
  const p = read('```\ndoneby plan\n- Shower · open\nsomething odd here\n```').plan
  assert.deepEqual(p.items[1].guessed, [C.UNREAD])
  assert.equal(p.items.length, 2)
})

test('ordinary text is not a card; the last of several is used', () => {
  assert.equal(C.readCard('Hello there.\n\nHow are you?'), null)
  assert.equal(C.readCard('- milk\n- eggs'), null)
  assert.equal(C.looksLikeCard('I am done by 5, see you'), false)
  const two = read('```\ndoneby plan\n- A · 5 min\n```\nand changed:\n```\ndoneby plan\n- B · 5 min\n```')
  assert.deepEqual([two.several, two.plan.items[0].name], [true, 'B'])
})

test('6:00 after getting up at 9:00 is the evening', () => {
  const p = read(
    'doneby plan\nUp 9:00\nMust-dos · done by 6:00\n- Dentist · at 2:30 · 30 min\n- Taxes · 30 min',
  ).plan
  assert.deepEqual([p.blocks![0].by, p.items[0].start], ['18:00', '14:30'])
})

test('a written card reads back the same', () => {
  const p = read(CARD).plan
  p.items[3].guessed = undefined
  const again = read(C.writeCard(p)).plan
  assert.deepEqual(JSON.parse(JSON.stringify(again)), JSON.parse(JSON.stringify(p)))
})

test('a table, a month in words, a question mark, and after midnight', () => {
  const t = read(
    '**doneby plan — Wednesday, 30 December 2026**\n| Task | Length |\n|---|---|\n| Shower | open |\n| Dentist | at 14:00, 45 min |',
  ).plan
  assert.equal(t.date, '2026-12-30')
  assert.deepEqual(
    t.items.map(i => [i.name, i.kind, i.start, i.minutes, i.guessed]),
    [
      ['Shower', 'open', undefined, undefined, undefined],
      ['Dentist', 'clock', '14:00', 45, undefined],
    ],
  )
  assert.equal(read('doneby plan · Dec 31, 2026\n- A · 5 min').plan.date, '2026-12-31')
  const p = read('doneby plan\nUp 14:00 · Bed 03:00\n- Film · at 00:30 · 2 h\n- Tidy desk · 20 min?').plan
  assert.equal(p.items[0].start, '24:30')
  assert.deepEqual([p.items[1].minutes, p.items[1].guessed], [20, ['minutes']])
})

test('a skill version footer line is read as metadata and never becomes a phantom task', () => {
  const c = read('doneby plan · 2026-12-30\n- Reading · 25 min\nskill: 2.1717a8')
  assert.equal(c.skillVersion, '2.1717a8')
  assert.deepEqual(
    c.plan.items.map(i => i.name),
    ['Reading'],
  )
})

test('an unconfirmed title keeps my words and says which one it is', () => {
  const p = read(
    'doneby plan\n- Reading · 25 min · book: the blue one (unconfirmed)\n- Study · 25 min (guess) · tag: that course (未確認)\n- Watch the film (unconfirmed) · open\n- Call about the unconfirmed order · 10 min\n- Cooking · open · dish: curry (guess)',
  ).plan.items
  assert.deepEqual([p[0].values, p[0].guessed], [{ book: 'the blue one' }, ['unconfirmed:book']])
  assert.deepEqual([p[1].tag, p[1].guessed], ['that course', ['minutes', 'unconfirmed:tag']])
  assert.deepEqual([p[2].name, p[2].guessed], ['Watch the film', ['unconfirmed']])
  assert.deepEqual([p[3].name, p[3].guessed], ['Call about the unconfirmed order', undefined])
  assert.deepEqual([p[4].values, p[4].guessed], [{ dish: 'curry' }, ['dish']])
})

test('messy unbulleted lines flag invalid times and zero lengths instead of silently dropping or accepting -5:00', () => {
  const c = read(
    '25:00 Weird hour 30m\n12:75 Bad mins 20m\n-5:00 Negative 15m\n00:00 Midnight 0m\nJust a line without time or length',
  )
  assert.equal(c.plan.items.length, 5)
  assert.deepEqual(
    c.plan.items.map(i => [i.name, i.start, i.minutes]),
    [
      ['Weird hour', '25:00', 30],
      ['Bad mins', undefined, 20],
      ['Negative', undefined, 15],
      ['Midnight', '24:00', undefined],
      ['Just a line without time or length', undefined, undefined],
    ],
  )
  assert.ok(c.plan.items[1].guessed?.includes(C.UNREAD))
  assert.ok(c.plan.items[2].guessed?.includes(C.UNREAD))
  assert.ok(c.plan.items[3].guessed?.includes(C.UNREAD))
  assert.ok(c.notes?.some(n => n.vars?.raw === '12:75'))
  assert.ok(c.notes?.some(n => n.vars?.raw === '-5:00'))
  assert.ok(c.notes?.some(n => n.vars?.raw === '0m'))
  assert.ok(c.notes?.some(n => n.vars?.t === '25:00'))
})

test('clean 2-line and 3-line plain schedules are accepted, while 1-line chat is rejected', () => {
  const two = read('10:00 Morning tea 15m\n11:00 Garden 40m')
  assert.deepEqual(
    two.plan.items.map(i => [i.name, i.start, i.minutes]),
    [
      ['Morning tea', '10:00', 15],
      ['Garden', '11:00', 40],
    ],
  )
  const three = read('09:00 Morning tea 15m\n10:00 Water plants 20m\n11:00 Call friend 15m')
  assert.equal(three.plan.items.length, 3)
  assert.equal(C.readCard('Wait 10m'), null)
})

test('a time with am or pm at the start of a line', () => {
  const one = (l: string) => {
    const i = read('doneby plan\n- ' + l).plan.items[0]
    return [i.start, i.name || i.module, i.minutes].join(' | ')
  }
  assert.equal(one('4:30 pm – Call the bank (10 min)'), '16:30 | Call the bank | 10')
  assert.equal(one('4:30pm Call the bank, 10 min'), '16:30 | Call the bank | 10')
  assert.equal(one('4:30 p.m. - Call the bank'), one('16:30 - Call the bank'))
  assert.equal(one('9 am: Call the bank'), one('09:00 Call the bank'))
  assert.equal(one('16:30 - 17:15 · Call the bank'), '16:30 | Call the bank | 45')
  assert.equal(one('4:30 pm - 5:15 pm · Call the bank'), one('16:30-17:15 · Call the bank'))
})
