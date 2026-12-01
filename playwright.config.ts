import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: false,
  workers: 1,
  timeout: 75000,
  use: {
    baseURL: 'http://127.0.0.1:4717/space-sim/',
    headless: true,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH, args: ['--use-gl=angle', '--use-angle=swiftshader'] },
  },
  webServer: {
    command: 'npm run preview -- --base /space-sim/ --host 127.0.0.1 --port 4717 --strictPort',
    url: 'http://127.0.0.1:4717/space-sim/',
    reuseExistingServer: false,
  },
})
