import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'dev-csp',
      apply: 'serve',
      transformIndexHtml(html) {
        return html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
      },
    },
    react(),
    tailwind(),
  ],
  server: { host: '127.0.0.1', port: 5186, strictPort: true },
  build: { target: 'es2023', chunkSizeWarningLimit: 1400 },
})
