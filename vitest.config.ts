import 'dotenv/config'
import { defineConfig } from 'vitest/config'
// Capture the explicit service URL before Vite sets BASE_URL to its asset path.
export default defineConfig({
  test: {
    include: ['tests/*.test.ts'],
    env: {
      TWIGGY_TEST_ORIGIN: process.env.BASE_URL || 'http://127.0.0.1:' + (process.env.PORT || 3000),
    },
  },
})
