import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: false,
    fileParallelism: false,
    testTimeout: 15000,
    hookTimeout: 15000,
  },
})
