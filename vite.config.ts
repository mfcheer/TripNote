import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/TripNote/' : '/',
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: {
    host: true,
    port: Number(process.env.PORT || 5173),
    strictPort: true,
    allowedHosts: ['.ts.net'],
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${process.env.API_PORT || '3002'}`,
        changeOrigin: true,
      },
    },
    watch: {
      ignored: ['**/src-tauri/**', '**/data/**'],
    },
  },
  preview: {
    host: true,
    allowedHosts: ['.ts.net'],
  },
})
