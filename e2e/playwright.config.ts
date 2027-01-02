/**
 * Runs against a site that is already up: BASE_URL, or https://DOMAIN.
 * LOCAL_BROWSER=msedge uses the Edge on this PC instead of downloading browsers.
 */
import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.BASE_URL ?? `https://${process.env.DOMAIN ?? "sekwaticode.co.za"}`;
const channel = process.env.LOCAL_BROWSER;

export default defineConfig({
  testDir: "./tests",
  timeout: 120_000,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL, trace: "retain-on-failure" },
  projects: channel
    ? [
        { name: "desktop", use: { ...devices["Desktop Chrome"], channel } },
        { name: "phone", use: { ...devices["Pixel 7"], channel } },
      ]
    : [
        { name: "chrome", use: devices["Desktop Chrome"] },
        { name: "firefox", use: devices["Desktop Firefox"] },
        { name: "safari", use: devices["Desktop Safari"] },
        { name: "android", use: devices["Pixel 7"] },
        { name: "iphone", use: devices["iPhone 14"] },
      ],
});
