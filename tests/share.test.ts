import './load.ts'
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import type { Module } from '../src/core/format.ts'
import type { TreeGroup } from '../src/core/plans.ts'

type Shared = import('../src/core/share.ts').Shared
/** It is this kind of thing. */
function isA<K extends Shared['kind']>(x: Shared, k: K) {
  assert.equal(x.kind, k)
  return x as Extract<Shared, { kind: K }>
}
const load = <T>(p: string) => import(p) as Promise<T>
const { S } = await load<typeof import('../src/core/state.ts')>('../src/core/state')
const H = await load<typeof import('../src/core/share.ts')>('../src/core/share')
const M = await load<typeof import('../src/core/modules.ts')>('../src/core/modules')
const E = await load<typeof import('../src/core/effort.ts')>('../src/core/effort')
const T = await load<typeof import('../src/core/trackers.ts')>('../src/core/trackers')
const P = await load<typeof import('../src/core/prompt.ts')>('../src/core/prompt')

beforeEach(() => {
  S.set.mods = []
  S.set.groups = []
  S.set.cafes = []
  delete S.set.trackers
  delete S.set.effort
  delete S.set.tags
})
const planks: Module = {
  id: 'planks',
  name: 'Planks',
  icon: '🧱',
  minutes: 5,
  size: 'medium',
  type: 'sets',
  reps: 3,
  description: 'the doctor said so',
  fields: [
    { key: 'kind', label: 'Variation', type: 'text' },
    { key: 'kg', label: 'Weight', type: 'number' },
  ],
  links: [{ name: 'How to', url: 'https://example.com/planks?user=me&token=abc#x' }],
}

test('an activity makes the round trip as plain text, without its note or what is personal in a link', () => {
  S.set.mods = [planks]
  const text = H.shareActivity(planks)
  assert.ok(!/doctor|token|user=me/.test(text), text)
  const { things, bad } = H.readShared('Here you go!\n```\n' + text + '\n```\nEnjoy: it')
  assert.equal(bad, 0)
  assert.equal(things.length, 1)
  const x = isA(things[0], 'activity')
  assert.deepEqual([x.name, x.module.reps, x.module.minutes, x.counts], ['Planks', 3, 5, 'timed'])
  assert.deepEqual(
    x.module.fields!.map(f => [f.label, f.type]),
    [
      ['Variation', 'text'],
      ['Weight', 'number'],
    ],
  )
  assert.equal(x.module.links![0].url, 'https://example.com/planks')
})

test('something with the same name is never replaced', () => {
  S.set.mods = [planks]
  const [x] = H.readShared(H.shareActivity(planks)).things
  assert.equal(H.nameFor(x), 'Planks 2')
  H.keepShared(x)
  assert.equal(S.set.mods!.length, 2)
  assert.equal(S.set.mods!.find(m => m.id === 'planks')!.description, 'the doctor said so')
  assert.equal(E.effortFor(S.set.mods!.find(m => m.id !== 'planks')!.id), 'timed')
})

test('people and places stay out, also out of names', () => {
  S.set.tags = {
    '@who': [
      { id: 'a', t: 'Sam' },
      { id: 'b', t: 'ケン' },
    ],
    '@place': [{ id: 'c', t: 'Old Park' }],
  } as never
  assert.equal(H.withoutNames('Walk with Sam'), 'Walk')
  assert.equal(H.withoutNames('Walk at Old Park'), 'Walk')
  assert.equal(H.withoutNames('ケンと散歩'), '散歩')
  assert.equal(H.withoutNames('Sample walk'), 'Sample walk')
  const g: TreeGroup = {
    id: 'w',
    name: 'Walk with Sam',
    items: [
      {
        t: 'Walk',
        m: 45,
        k: 'walk',
        d: 'secret note',
        with: [{ id: 'a', t: 'Sam' }],
        place: { id: 'c', t: 'Old Park' },
        linked: { coffee: { n: 2, values: { cafe: 'Old Mill' } } },
        inside: [{ t: 'Podcast', m: 30, k: 'podcast', tag: 'My show' }],
      },
    ],
    createdAt: 1,
    bundle: true,
  } as never
  const text = H.shareBundle(g)
  assert.ok(!/Sam|Park|Mill|secret|show/.test(text), text)
  const b = isA(H.readShared(text).things[0], 'bundle')
  assert.equal(b.name, 'Walk')
  assert.equal(b.tpl.k, 'walk')
  assert.deepEqual(b.tpl.linked, { coffee: { n: 2 } })
  assert.deepEqual(
    b.tpl.inside!.map(k => k.k),
    ['podcast'],
  )
})

test('a tracker is shared without a single value', () => {
  const t = { id: 'mood', name: 'Mood', type: 'number', per: 'many', unit: 'of 10', on: true } as const
  S.set.trackers = [t]
  const x = isA(H.readShared(H.shareTracker(t)).things[0], 'tracker')
  assert.equal(x.tracker.per, 'many')
  assert.ok(H.keepShared(x))
  assert.deepEqual(
    T.trackersOn().map(y => y.name),
    ['Mood', 'Mood 2'],
  )
})

test('code, HTML, bad links and huge texts do no harm', () => {
  const bad = [
    'doneby share',
    'activity: <img src=x onerror=alert(1)>Planks<script>alert(1)</script>',
    'minutes: 99999',
    'size: enormous',
    'constructor: x',
    '__proto__: y',
    'link: click = javascript:alert(1)',
    'link: data = data:text/html;base64,AAAA',
    'link: hidden = https://example.com@evil.example/x',
    'link: good = http://example.com/a',
    'details: ' + Array.from({ length: 50 }, (_, i) => 'd' + i).join(','),
    'run: alert(1)',
  ].join('\n')
  const { things } = H.readShared(bad)
  assert.equal(things.length, 1)
  const x = isA(things[0], 'activity')
  assert.ok(!/[<>]/.test(JSON.stringify(x)))
  assert.equal(x.module.minutes, 30)
  assert.deepEqual(
    x.module.links!.map(l => l.url),
    ['http://example.com/a'],
  )
  assert.ok(x.module.fields!.length <= 8)
  assert.equal(({} as Record<string, unknown>).y, undefined)
  assert.ok(H.readShared((H.HEAD + '\nactivity: A\n').repeat(5000)).things.length <= 12)
  assert.deepEqual(
    H.readShared('activity: Planks\nminutes: 5').things,
    [],
    'only after the first line says so',
  )
  assert.deepEqual(H.readShared('doneby share\ntracker:\nkind: number').things, [])
})

test('the examples in the prompt for an AI are read by the app', () => {
  const { things, bad } = H.readShared(P.makePrompt())
  assert.equal(bad, 0)
  assert.deepEqual(
    things.map(x => x.kind),
    ['activity', 'bundle', 'tracker'],
  )
  assert.ok(M.allModules().length)
})
