import { defineConfig } from 'vite'
import swVersion from './scripts/sw-version.mjs'
import touchHover from './scripts/touch-hover.mjs'

// base './' so the built app works from any folder (GitHub Pages, or opened locally)
export default defineConfig({
  base: './',
  server: { port: 5173, strictPort: false },
  css: { postcss: { plugins: [touchHover()] } }, // nothing stays lit after a tap
  plugins: [swVersion()], // versions the offline cache in dist/sw.js
})
