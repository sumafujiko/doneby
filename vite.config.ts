import { defineConfig } from 'vite'

// base './' so the built app works from any folder (GitHub Pages, or opened locally)
export default defineConfig({
  base: './',
  server: { port: 5173, strictPort: false },
})
