// What can be chosen when something ends (src/core/ending.ts), and the notification that offers it (public/sw.js).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CHOICES, choicesAt, longer } from '../src/core/ending.ts'
import { asked, isRestOver, makeBreakRest } from '../src/core/play.ts'
import type { Item } from '../src/core/types.ts'

const M = 60_000

test('every moment offers a real choice, never just the next task', () => {
  for (const m of Object.keys(CHOICES) as (keyof typeof CHOICES)[]) assert.ok(choicesAt(m).length >= 2, m)
  assert.deepEqual(choicesAt('up'), ['done', 'more', 'break'])
  assert.deepEqual(choicesAt('choose'), ['break', 'go'])
  assert.deepEqual(choicesAt('over', { begun: true }), ['go', 'more', 'done'])
  assert.deepEqual(choicesAt('up', { fixed: true }), ['done', 'break'])
})

test('a break that is only asked about does not run', () => {
  const next = { id: 'b', status: 'todo', m: 30 } as Item,
    r = asked(makeBreakRest('2026-12-13', next, 5, 0))!
  assert.equal(r.waiting, true)
  assert.equal(isRestOver(r, 99 * M), false)
  assert.equal(isRestOver({ ...r, waiting: false }, 5 * M), true)
  assert.equal(asked(null), null)
})

test('+10 min on a break: longer while it runs, from now once it is over', () => {
  assert.equal(longer(5, 0, 10), 15)
  assert.equal(longer(5, 8 * M, 10), 18)
})

/** The service worker with nothing of doneby open. */
function closedWorker() {
  const on: Record<string, (e: unknown) => void> = {},
    shown: { title: string; actions: { action: string; title: string }[]; data: any }[] = [],
    self = {
      addEventListener: (t: string, f: (e: unknown) => void) => (on[t] = f),
      clients: { matchAll: async () => [] },
      registration: {
        showNotification: async (title: string, o: object) => void shown.push({ title, ...o } as never),
        getNotifications: async () => [
          { close: () => shown.push({ title: 'closed', actions: [], data: null }) },
        ],
      },
    }
  const store = { add: () => req(1), count: () => req(1) }
  function req(result: unknown) {
    const r: any = { result }
    queueMicrotask(() => r.onsuccess?.())
    return r
  }
  const indexedDB = {
    open: () => req({ transaction: () => ({ objectStore: () => store }), close() {} }),
  }
  new Function('self', 'indexedDB', readFileSync('public/sw.js', 'utf8'))(self, indexedDB)
  const run = async (type: string, e: object) => {
    let p: unknown
    on[type]({ ...e, waitUntil: (x: unknown) => (p = x) })
    await p
    return shown.at(-1)!
  }
  return {
    show: (state: object, alert?: object) => run('message', { data: { type: 'doneby-note', state, alert } }),
    tap: (action: string) =>
      run('notificationclick', {
        action,
        notification: { tag: 'doneby-now', data: shown.at(-1)!.data, close() {} },
      }),
  }
}
const state = (o: object = {}) => ({
  m: 'up',
  fin: 0,
  rest: 0,
  acts: { ...CHOICES },
  tasks: ['A', 'B'].map(t => ({
    id: t,
    t,
    name: t,
    at: 0,
    n: 10,
    left: 1,
    of: 0,
    dl: 'Task complete',
    brk: 5,
    srest: 0,
  })),
  w: {
    by: 'by {t}',
    now: 'now',
    next: 'next',
    rest: 'until {t}',
    go: 'Resume',
    goNext: 'Start next task',
    goSet: 'set',
    more: '+{n} min',
    brk: 'Start break',
    what: '?',
  },
  ...o,
})
const labels = (n: { actions: { title: string }[] }) => n.actions.map(a => a.title)

test('the notification asks step by step while doneby is closed', async () => {
  const w = closedWorker()
  assert.deepEqual(labels(await w.show(state(), { title: 'Time is up', body: '?' })), [
    'Task complete',
    '+10 min',
  ])
  assert.deepEqual(labels(await w.tap('done')), ['Start break', 'Start next task'])
  const rest = await w.tap('break')
  assert.deepEqual(labels(rest), ['Start next task', '+10 min'])
  assert.equal(rest.data.m, 'rest')
  assert.deepEqual(labels(await w.tap('go')), ['Task complete', '+10 min'])
  assert.equal((await w.tap('done')).title, 'closed')
})

test('one that only came to ask is gone once something runs again', async () => {
  const w = closedWorker()
  await w.show(state({ once: true }), { title: 'Time is up', body: '?' })
  assert.deepEqual(labels(await w.tap('done')), ['Start break', 'Start next task'])
  assert.equal((await w.tap('go')).title, 'closed')
})
