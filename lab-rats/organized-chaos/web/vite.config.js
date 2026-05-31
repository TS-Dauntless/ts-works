import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5174,
    proxy: {
      '/lab/organized-chaos': 'http://localhost:3001',
      '/ws/lab/organized-chaos': {
        target: 'ws://localhost:3001',
        ws: true,
      },
    },
  },
})
