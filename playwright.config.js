// E2E 테스트 (PRD §13.4). 실행: npm run e2e
// 서버는 `gradlew bootTestRun`으로 띄우며, 일회용 PostgreSQL(Testcontainers)을 써서 실제 기록을 건드리지 않는다.

import { defineConfig, devices } from '@playwright/test';

const PORT = 18080;
const gradlew = process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew';

export default defineConfig({
  testDir: 'src/test/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1280, height: 860 },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 860 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 860 } } },
  ],
  webServer: {
    command: `${gradlew} bootTestRun --args=--server.port=${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
