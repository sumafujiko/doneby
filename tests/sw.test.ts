import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('offline service worker registers without waiting for window load', () => {
  const main = readFileSync('src/main.ts', 'utf8')
  assert.match(main, /serviceWorker\.register\(['"]\.\/sw\.js['"]/)
  assert.equal(/addEventListener\(['"]load['"]/.test(main), false)
})

test('offline service worker precaches fresh shell HTML and falls back offline', () => {
  const sw = readFileSync('public/sw.js', 'utf8')
  assert.match(sw, /cache:\s*['"]reload['"]/)
  assert.match(sw, /Promise\.allSettled/)
  assert.match(sw, /caches\.match\(['"]\.\/['"]\)/)
})
