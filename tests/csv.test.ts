// Tests for Excel-safe CSV exports (history and coffee): UTF-8 BOM, Japanese text, formula injection safety,
// pre-event unreliability tagging, and accurate time totals.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { DayEvent } from '../src/core/events.ts'
import type { Day, Item } from '../src/core/types.ts'

const { buildCsv, coffeeCsv, csvCell, historyCsv } =
  (await import('../src/core/csv.ts')) as typeof import('../src/core/csv')

const T0 = new Date(2026, 4, 4, 9, 0).getTime()
const M = 60000

const ev = (
  id: string,
  type: string,
  min: number,
  itemId: string,
  extra: Partial<DayEvent> = {},
): DayEvent => ({
  id,
  v: 1,
  at: T0 + min * M,
  tz: 540,
  date: '2026-05-04',
  device: 'pc',
  type,
  itemId,
  activity: itemId,
  name: itemId,
  ...extra,
})

const item = (id: string, t: string, extra: Partial<Item> = {}): Item =>
  ({ id, k: id, t, m: 25, w: 'mid', ic: '', status: 'done', ...extra }) as Item

test('csvCell protects against Excel formula injection while keeping real numbers numeric', () => {
  assert.equal(csvCell('=SUM(A1:A10)'), "'=SUM(A1:A10)")
  assert.equal(csvCell('+cmd|"/c calc"!A0'), '"\'+cmd|""/c calc""!A0"')
  assert.equal(csvCell('-2+3'), "'-2+3")
  assert.equal(csvCell('@SUM(1+1)'), "'@SUM(1+1)")
  assert.equal(csvCell('\t=1+1'), '"\'\t=1+1"')
  assert.equal(csvCell('  =HYPERLINK("http://x")'), '"\'  =HYPERLINK(""http://x"")"')
  // Numeric values remain plain numbers for Excel math
  assert.equal(csvCell(42), '42')
  assert.equal(csvCell(-15), '-15')
  assert.equal(csvCell(3.5), '3.5')
})

test('buildCsv starts with UTF-8 BOM, uses CRLF, and preserves Japanese text cleanly', () => {
  const out = buildCsv(['date', 'task', 'note'], [['2026-05-04', '読書・日本語', '喫茶店, "特製"']])
  assert.equal(out.startsWith('\uFEFF'), true)
  assert.equal(out.includes('\r\n'), true)
  assert.equal(out.includes('読書・日本語'), true)
  assert.equal(out.includes('"喫茶店, ""特製"""'), true)
})

test('historyCsv exports event sessions accurately and marks pre-event days as unreliable', () => {
  const legacyDay: Day = {
    date: '2026-05-01',
    items: [item('old1', '古い読書', { m: 30, status: 'done', startAt: T0, doneAt: T0 + 30 * M })],
    coffee: [],
    startedAt: T0,
  }
  const eventDay: Day = {
    date: '2026-05-04',
    items: [
      item('read', '読書', { m: 25, values: { book: '=EVIL()' }, tag: '小説' }),
      item('walk', '散歩', { m: 15, status: 'done' }), // ticked without timer
    ],
    coffee: [],
    startedAt: T0,
  }
  const events: DayEvent[] = [
    ev('e1', 'started', 0, 'read', { name: '読書', data: { planned: 25, details: { book: '=EVIL()' } } }),
    ev('e2', 'paused', 10, 'read', { name: '読書' }),
    ev('e3', 'resumed', 15, 'read', { name: '読書' }),
    ev('e4', 'finished', 35, 'read', { name: '読書' }),
  ]

  const csv = historyCsv([legacyDay, eventDay], events)
  assert.equal(csv.startsWith('\uFEFF'), true)
  const lines = csv.slice(1).trim().split('\r\n')
  // Header + legacy row + 2 stretches for read + 1 untimed row for walk
  assert.equal(lines.length, 5)
  assert.ok(
    lines[1].includes('2026-05-01') && lines[1].includes('unreliable') && lines[1].includes('pre-events'),
  )
  // First stretch has planned=25, real=10; second stretch has planned='', real=20 (total 30m, planned 25m)
  assert.ok(lines[2].includes(',25,10,') && lines[2].includes('sure,events'))
  assert.ok(lines[3].includes(',,20,') && lines[3].includes('sure,events'))
  // Formula-looking book title is safe
  assert.ok(!lines[2].includes(',=EVIL()'))
  assert.ok(lines[4].includes('散歩') && lines[4].includes('unreliable,untimed'))
})

test('coffeeCsv exports legacy cups and coffee module entries without double counting and guards formulas', () => {
  const day1: Day = {
    date: '2026-05-03',
    items: [],
    coffee: [
      { t: T0, w: '東京珈琲', dr: 'カフェラテ', p: 4.5 },
      { t: T0 + 60 * M, w: '=SUM(1,2)', dr: '+Espresso', p: 3.2 },
    ],
  }
  const day2: Day = {
    date: '2026-05-04',
    items: [
      item('c1', 'Coffee', {
        k: 'coffee',
        values: { cups: 2, where: 'Home', spend: 1.5 },
        doneAt: T0,
      }),
    ],
    coffee: [],
  }

  const csv = coffeeCsv([day1, day2])
  assert.equal(csv.startsWith('\uFEFF'), true)
  const lines = csv.slice(1).trim().split('\r\n')
  assert.equal(lines.length, 5) // header + 2 legacy cups + 2 module cups
  assert.ok(lines[1].includes('東京珈琲,カフェラテ,1,4.50'))
  assert.ok(lines[2].includes("'=SUM(1,2)") && lines[2].includes("'+Espresso"))
  assert.ok(lines[3].includes('2026-05-04') && lines[3].includes('Home,Coffee,1,0.75,coffee-module'))
})

test('coffeeCsv keeps both legacy home cups and separate coffee-module café entries on the same day', () => {
  const mixedDay: Day = {
    date: '2026-05-05',
    coffee: [{ t: T0, w: 'Home', dr: 'Home coffee', p: 0 }],
    items: [
      item('c2', 'Coffee', {
        k: 'coffee',
        values: { cups: 2, where: '東京珈琲', spend: 9 },
        doneAt: T0 + 60 * M,
      }),
    ],
  }
  const csv = coffeeCsv([mixedDay])
  const lines = csv.slice(1).trim().split('\r\n')
  assert.equal(lines.length, 4) // header + 1 home cup + 2 café cups
  assert.ok(lines[1].includes('Home,Home coffee,1,0.00,coffee-log'))
  assert.ok(lines[2].includes('東京珈琲,Coffee,1,4.50,coffee-module'))
  assert.ok(lines[3].includes('東京珈琲,Coffee,1,4.50,coffee-module'))
})
