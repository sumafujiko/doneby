// Quick add (src/core/quick.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseQuick, spokenTime } from '../src/core/quick.ts'

test('name, length, pinned time and size in any order', () => {
  assert.deepEqual(parseQuick('gym 45m 9:00 big'), { t: 'Gym', m: 45, at: '09:00', w: 'major' })
  assert.deepEqual(parseQuick('17:30 deep work 2h'), { t: 'Deep work', m: 120, at: '17:30' })
  assert.deepEqual(parseQuick('read 3x 25m'), { t: 'Read', m: 25, reps: 3 })
  assert.deepEqual(parseQuick('walk 1h30'), { t: 'Walk', m: 90 })
  assert.deepEqual(parseQuick('call mum 7pm'), { t: 'Call mum', at: '19:00' })
})

test('just a name is fine; nothing but numbers is not a task', () => {
  assert.deepEqual(parseQuick('stretch'), { t: 'Stretch' })
  assert.equal(parseQuick('45m 9:00'), null)
  assert.equal(parseQuick('   '), null)
})

test('lengths with a space, and sizes left in the name when asked', () => {
  assert.deepEqual(parseQuick('ring the bank 10 min', false), { t: 'Ring the bank', m: 10 })
  assert.deepEqual(parseQuick('Paint 2 hours', false), { t: 'Paint', m: 120 })
  assert.deepEqual(parseQuick('Big shop', false), { t: 'Big shop' })
  assert.deepEqual(parseQuick('Dentist 15:00', false), { t: 'Dentist', at: '15:00' })
})

test('clock text stays in the name when parseTime is false', () => {
  assert.deepEqual(parseQuick('Late night 23:55', true, false), { t: 'Late night 23:55' })
  assert.deepEqual(parseQuick('Midnight 00:00 20m', true, false), { t: 'Midnight 00:00', m: 20 })
})

test('"at 12" is a time, the next one the clock will show', () => {
  const say = (t: string, now: number) => parseQuick(spokenTime(t, now), false),
    nine = 9 * 60 + 20
  assert.deepEqual(say('Lunch with Maria at 12', nine), { t: 'Lunch with Maria', at: '12:00' })
  assert.deepEqual(say('dentist at 3', nine), { t: 'Dentist', at: '15:00' })
  assert.deepEqual(say('dentist at 3 for 45 min', nine)?.at, '15:00')
  assert.deepEqual(say('Call mum at 7 pm', nine), { t: 'Call mum', at: '19:00' })
  assert.deepEqual(say('breakfast at 10.30', nine), { t: 'Breakfast', at: '10:30' })
  // in the afternoon, "at 5" is this evening, and at night nothing is made up
  assert.equal(say('tea at 5', 16 * 60)?.at, '17:00')
  assert.equal(say('dinner at 19:00', nine)?.at, '19:00')
  assert.equal(say('wake up at 07:00', nine)?.at, '07:00')
  // a number that is no time
  assert.deepEqual(say('Look at 3 flats', nine), { t: 'Look at 3 flats' })
  assert.deepEqual(say('Look at 25', nine), { t: 'Look at 25' })
})

test('a length after a comma, with or without a space', () => {
  for (const s of [
    'Write the report, 2 h',
    'Write the report 2 h',
    'Write the report, 2h',
    'Write the report, 120 min',
  ])
    assert.deepEqual(parseQuick(s), { t: 'Write the report', m: 120 }, s)
  assert.deepEqual(parseQuick('Call Robin, 20:00'), { t: 'Call Robin', at: '20:00' })
  // a comma inside the name stays
  assert.deepEqual(parseQuick('Milk, bread and 2 apples'), { t: 'Milk, bread and 2 apples' })
})
