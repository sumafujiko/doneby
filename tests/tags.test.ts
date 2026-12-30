// Tags keep their id: renamed or merged, old days and the history follow, on every device.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Item, Settings, TagEntry } from '../src/core/types.ts'

const T = (await import('../src/core/tags.ts')) as typeof import('../src/core/tags')
const { mergeSettings3Way } =
  (await import('../src/core/syncMerge.ts')) as typeof import('../src/core/syncMerge')

const it = (x: Partial<Item>) =>
  ({ id: 'a', k: 'read', t: 'Read', m: 30, w: 'mid', ic: '', status: 'done', ...x }) as Item
const free = () => false

test('a renamed tag changes how old tasks and old history read', () => {
  // saved long before tags had ids: a plain string, a task and an event that only know the label
  const book = { read: ['lofi', { t: 'Reader', u: 'https://r.example' }] as (string | TagEntry)[] }
  const old = it({ tag: 'LOFI' }),
    past = { tag: 'lofi', activity: 'read', name: 'Read' }
  const id = T.itemTagId(old)!
  assert.equal(id, T.entryId('read', 'lofi'))
  const next = { read: T.renameTag(book.read, 'read', id, 'Lo-fi beats') }
  assert.equal(T.tagOf(next, old)!.t, 'Lo-fi beats')
  assert.equal(T.tagInHistory(next, past)!.t, 'Lo-fi beats')
  assert.equal(T.tagOf(next, it({ tag: 'Reader' }))!.u, 'https://r.example')
  // a tag nobody saved still reads as it is
  assert.equal(T.tagOf(next, it({ tag: 'other' }))!.t, 'other')
})

test('renaming to a name that exists merges the two', () => {
  const list = T.renameTag(
    ['lofi', { t: 'Lo-fi', u: 'https://l.example' }],
    'read',
    T.tagIdFor('read', 'lofi'),
    'lo-FI',
  )
  assert.equal(list.length, 1)
  const book = { read: list }
  for (const tag of ['lofi', 'Lo-fi']) assert.equal(T.tagOf(book, it({ tag }))!.t, 'Lo-fi')
  assert.deepEqual(
    T.allIds('read', list[0]).sort(),
    [T.tagIdFor('read', 'lofi'), T.tagIdFor('read', 'Lo-fi')].sort(),
  )
})

test('a new tag with the old name of a renamed one is its own tag', () => {
  const id = T.tagIdFor('read', 'A'),
    list = T.renameTag(['A'], 'read', id, 'B')
  const book = { read: list }
  const used = T.useTag(list, 'read', { t: 'A' }, x => T.tagIndex(book).has(x))
  assert.notEqual(used.entry.id, id)
  const now = { read: used.list }
  assert.equal(T.tagOf(now, it({ tag: 'A' }))!.t, 'B') // the old task
  assert.equal(T.tagOf(now, it({ tag: 'A', tagId: used.entry.id }))!.t, 'A') // the new one
  // using a known tag again keeps its id and moves it to the front
  assert.equal(T.useTag(used.list, 'read', { t: 'b' }, free).entry.id, id)
})

test('two devices: a rename here and a link there end up on one tag', () => {
  const set = (read: (string | TagEntry)[]) => ({ reps: 3, tags: { read } }) as unknown as Settings
  const id = T.tagIdFor('read', 'lofi')
  const meta = { localAt: 1, remoteAt: 2, localDev: 'a', remoteDev: 'b' }
  const out = mergeSettings3Way(
    set([{ t: 'lofi' }]),
    set([{ id, t: 'Lo-fi' }]),
    set([{ t: 'lofi', u: 'https://x.example' }]),
    meta,
    false,
  )!
  assert.deepEqual(out.tags!.read, [{ id, t: 'Lo-fi', u: 'https://x.example' }])
  // merged here while the other device used the tag that is gone now
  const m = mergeSettings3Way(
    set(['a', 'b']),
    set(T.mergeTag(['a', 'b'], 'read', T.tagIdFor('read', 'a'), T.tagIdFor('read', 'b'))),
    set([{ t: 'a', u: 'https://x.example' }, 'b']),
    meta,
    false,
  )!
  assert.equal(m.tags!.read.length, 1)
})
