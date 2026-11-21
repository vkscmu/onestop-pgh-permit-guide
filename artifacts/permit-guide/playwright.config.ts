import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
export default defineConfig({
  testDir: "./tests/browser",
  outputDir: "../../generated-artifacts/permit-browser",
  reporter: "list",
  workers: 1,
  use: {
    baseURL: "http://localhost:80", headless: true, trace: "retain-on-failure",
    // Replit supplies a Chromium with its Nix shared libraries. Else use Playwright's browser.
    launchOptions: existsSync("/repl/tools/bin/chromium") ? { executablePath: "/repl/tools/bin/chromium" } : {},
  },
  projects: [
    { name: "desktop-keyboard", use: { browserName: "chromium", viewport: { width: 1280, height: 900 } } },
    { name: "mobile", use: { browserName: "chromium", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
});
