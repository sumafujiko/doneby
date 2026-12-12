// Vite plugin: after a build, fill in dist/sw.js (copied from public/sw.js)
// with a version and the list of files to keep offline. A new version means
// a new cache, so installed apps pick up each deploy and drop the old files.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const ICONS = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'icon.svg']

export default function swVersion() {
  let outDir = 'dist'
  let files = []
  let hash = ''
  return {
    name: 'doneby-sw',
    apply: 'build',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir)
    },
    generateBundle(_, bundle) {
      const names = Object.keys(bundle).sort()
      files = names.filter(f => !f.endsWith('.map') && f !== 'index.html')
      const h = createHash('sha256')
      for (const f of names) {
        const item = bundle[f]
        h.update(f)
        h.update(item.type === 'chunk' ? item.code : item.source)
      }
      hash = h.digest('hex').slice(0, 10)
    },
    closeBundle() {
      const sw = resolve(outDir, 'sw.js')
      if (!existsSync(sw)) return
      const shell = [
        './',
        './manifest.webmanifest',
        ...ICONS.map(f => './icons/' + f),
        ...files.map(f => './' + f),
      ]
      const src = readFileSync(sw, 'utf8')
        .replace("const VERSION = 'dev'", `const VERSION = '${hash}'`)
        .replace(/const SHELL = \[.*\]/, `const SHELL = ${JSON.stringify(shell)}`)
      writeFileSync(sw, src)
    },
  }
}
