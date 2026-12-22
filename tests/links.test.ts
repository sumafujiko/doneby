import { test } from 'node:test'
import assert from 'node:assert/strict'
import { KIT, ensureGoodreadsLink } from '../src/core/content.ts'
import type { Module } from '../src/core/format.ts'

test('KIT.read includes ッツ Reader, Lo-fi, and Goodreads', () => {
  assert.deepEqual(KIT.read, [
    ['ッツ Reader', 'https://reader.ttsu.app'],
    ['Lo-fi', 'https://www.youtube.com/watch?v=jfKfPfyJRdk'],
    ['Goodreads', 'https://www.goodreads.com/'],
  ])
})

test('ensureGoodreadsLink appends Goodreads to saved Reading module overrides once', () => {
  const mods: Module[] = [
    {
      id: 'read',
      name: 'Reading',
      size: 'big',
      minutes: 25,
      links: [
        { name: 'ッツ Reader', url: 'https://reader.ttsu.app' },
        { name: 'Lo-fi', url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk' },
      ],
    },
    {
      id: 'gym',
      name: 'Gym',
      size: 'big',
      minutes: 45,
      links: [{ name: 'Log', url: 'https://example.com' }],
    },
  ]
  assert.equal(ensureGoodreadsLink(mods), true)
  assert.equal(mods[0].links?.length, 3)
  assert.deepEqual(mods[0].links?.[2], { name: 'Goodreads', url: 'https://www.goodreads.com/' })
  assert.equal(mods[1].links?.length, 1)
  // Running again does not duplicate
  assert.equal(ensureGoodreadsLink(mods), false)
  assert.equal(mods[0].links?.length, 3)
})
