import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "*.pw.ts",
  outputDir: "../build/web-tests",
  workers: 1,
  timeout: 20_000,
  use: {
    baseURL: "http://127.0.0.1:4174",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  webServer: {
    command: "bun run web",
    cwd: "..",
    env: { PORT: "4174" },
    url: "http://127.0.0.1:4174",
  },
});
