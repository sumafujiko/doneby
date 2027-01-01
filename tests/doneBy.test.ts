// One done-by time, one sign for "not certain yet", and finished things that stay calm.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { Day } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const { atDate, hm } = await load<typeof import('../src/core/time')>('../src/core/time.ts')
const { S } = await load<typeof import('../src/core/state')>('../src/core/state.ts')

const D = P.LIVE_DATE
const show = (items: object[]) => {
  S.viewDate = D
  S.timer = null
  S.edit = null
  S.screen = 'edit'
  S.day = {
    date: D,
    items: items.map((i, n) => ({ id: 'a' + n, status: 'todo', prio: 'steady', ...i })),
    coffee: [],
    brief: {},
    v3: 1,
    v4: 1,
    planStart: atDate('10:00', D),
  } as unknown as Day
}

test('an uncertain length gives the done-by time a "~", and the time itself stays what it is', () => {
  show([{ t: 'Clean', m: 30, kind: 'open' }])
  assert.ok(P.unsureBy() > 0)
  assert.equal(P.doneByAt(), '~' + hm(P.finish().tasks))
  assert.equal(P.finishIf().by, P.doneByAt())
  show([{ t: 'Clean', m: 30 }])
  assert.equal(P.unsureBy(), 0)
  assert.equal(P.doneByAt(), hm(P.finish().tasks))
})

test('the done-by time never changes by itself to show that it is uncertain', () => {
  const head = readFileSync('src/features/head/head.ts', 'utf8')
  assert.doesNotMatch(head, /setInterval/)
  assert.doesNotMatch(readFileSync('src/features/head/head.css', 'utf8'), /data-g/)
})

test('the notification says "~" too', () => {
  assert.match(readFileSync('public/sw.js', 'utf8'), /state\.soft \? '~'/)
})

test('a finished task in a list has no red tick', () => {
  const css = readFileSync('src/features/list/list.css', 'utf8')
  for (const m of css.matchAll(/#plo[^{}]*(?:\.dn|lsDoneChk)[^{}]*\{([^}]*)\}/g))
    assert.doesNotMatch(m[1], /var\(--acc\)/)
})
