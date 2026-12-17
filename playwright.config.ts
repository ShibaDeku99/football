import { defineConfig } from "@playwright/test"
export default defineConfig({
  testDir: "test",
  testMatch: "*.spec.ts",
  use: {
    channel: process.env.BROWSER_CHANNEL || "msedge",
    baseURL: process.env.TEST_URL || "http://127.0.0.1:3000",
    timezoneId: "Asia/Ho_Chi_Minh",
    viewport: { width: 1440, height: 1000 },
  },
  timeout: 90000,
  expect: { timeout: 16000 },
  workers: 2,
})
