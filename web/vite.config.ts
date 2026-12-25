import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// [FIX : URL API] En développement, le proxy Vite redirige /auth, /spaces, /bookings, /metrics
// et /health vers l'API Express (localhost:3000) pour éviter les URLs codées en dur et les
// problèmes CORS. En production (staging), VITE_API_URL dans le .env du build remplace la base.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/auth': { target: 'http://localhost:3000', changeOrigin: true },
      '/spaces': { target: 'http://localhost:3000', changeOrigin: true },
      '/bookings': { target: 'http://localhost:3000', changeOrigin: true },
      '/qr': { target: 'http://localhost:3000', changeOrigin: true },
      '/health': { target: 'http://localhost:3000', changeOrigin: true },
    },
  },
})
