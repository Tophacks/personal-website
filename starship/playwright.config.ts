import { defineConfig } from '@playwright/test';

/**
 * E2E runs against the *built* bundle served from the repository root, exactly like production (/ship/ next to /assets).
 * WebGL runs on the CPU (SwiftShader) in CI/containers, so frame rates measured there are NOT representative of real GPUs.
 * Set CHROMIUM_PATH to use a pre-installed browser instead of `npx playwright install chromium`.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 150_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['json', { outputFile: 'docs/test-results/e2e-results.json' }]],
  use: {
    baseURL: 'http://localhost:8124',
    viewport: { width: 1280, height: 720 },
    trace: 'off',
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
    },
  },
  webServer: { command: 'python3 -m http.server 8124 --directory ..', url: 'http://localhost:8124/ship/index.html', reuseExistingServer: true, timeout: 30_000 },
});
