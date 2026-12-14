// Quick add (src/core/quick.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseQuick } from '../src/core/quick.ts'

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
