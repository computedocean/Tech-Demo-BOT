import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const root = path.dirname(fileURLToPath(import.meta.url))
const a2aPort = process.env.A2A_PORT ?? '46210'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(root, 'src'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5198,
    strictPort: true,
    proxy: {
      '/agents': {
        target: `http://127.0.0.1:${a2aPort}`,
        changeOrigin: false,
      },
      '/desk': {
        target: `http://127.0.0.1:${a2aPort}`,
        changeOrigin: false,
      },
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 5198,
    strictPort: true,
  },
})
