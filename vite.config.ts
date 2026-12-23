import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Relative asset paths, so the same build works at any subpath
  // (each branch is published to its own folder on GitHub Pages).
  base: './',
})
