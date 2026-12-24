import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  use: {
    baseURL: 'http://127.0.0.1:5189',
    browserName: 'chromium',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH },
  },
  webServer: {
    gracefulShutdown: { signal: 'SIGTERM', timeout: 2000 },
    command:
      'node node_modules/vite/bin/vite.js preview --outDir dist-demo --host 127.0.0.1 --port 5189 --strictPort',
    url: 'http://127.0.0.1:5189',
  },
  reporter: 'list',
})
