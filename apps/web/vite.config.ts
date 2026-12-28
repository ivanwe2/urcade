import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), tailwindcss()],
  build: {
    // Older iPhones and Android phones are at the party too.
    target: ['es2022', 'safari16.4', 'chrome109', 'firefox115'],
    assetsInlineLimit: 0, // the CSP allows no inline scripts
  },
  server: {
    host: true,
    proxy: { '/ws': { target: 'ws://localhost:8080', ws: true }, '/api': 'http://localhost:8080' },
  },
})
