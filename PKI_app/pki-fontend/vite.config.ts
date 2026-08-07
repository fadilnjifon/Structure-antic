import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'https://pki-1.onrender.com',
      }
    },
    fs: { allow: ['..'] }
  },
  optimizeDeps: {
    include: ['d3-format', 'd3-scale', 'd3']
  }
})