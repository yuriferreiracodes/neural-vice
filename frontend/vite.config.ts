import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const backendUrl = process.env.BACKEND_URL ?? 'http://localhost:8000'
const usePolling = process.env.VITE_USE_POLLING === 'true'

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    // The dev server is reached as "localhost" from the host and as "frontend" from other containers.
    allowedHosts: ['localhost', 'frontend'],
    watch: usePolling ? { usePolling: true, interval: 300 } : undefined,
    proxy: {
      '/api': { target: backendUrl, changeOrigin: true },
    },
  },
  build: {
    chunkSizeWarningLimit: 4000,
  },
})
