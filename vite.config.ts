import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // A fixed port of its own, so links from Supabase emails land on Tempo and
  // not on another project's dev server.
  server: { port: 5180, strictPort: true },
  test: {
    include: ['src/**/*.test.ts'],
  },
})
