import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Relative asset paths, so the same build works at any subpath
  // (each branch is published to its own folder on GitHub Pages).
  base: './',
  // `npm run dev` has no functions, so it borrows the live site's show API. That needs no Phish.net key.
  // To work on the API itself, run `npx netlify-cli dev` instead.
  server: { proxy: { '/api': { target: 'https://phish-rings.netlify.app', changeOrigin: true } } },
})
