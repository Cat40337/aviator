import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
const headers = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
}
export default defineConfig(({ mode }) => {
  const { AVIATOR_BACKEND: target } = loadEnv(mode, process.cwd(), 'AVIATOR_')
  const proxy = target ? { '/api': { target }, '/ws': { target, ws: true } } : undefined
  return {
    plugins: [react()],
    base: './',
    server: { headers, port: 5174, host: '127.0.0.1', proxy },
    preview: { headers, host: '127.0.0.1', proxy },
    build: { target: 'es2022' },
  }
})
