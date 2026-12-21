import { defineConfig, devices } from "@playwright/test";

import base from "./playwright.config.mjs";

// Renders the demo illustration for the docs; see e2e/marketing/README.md.
export default defineConfig({
  ...base,
  testDir: "./e2e/marketing",
  testMatch: "**/*.shot.mts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  projects: [
    {
      name: "marketing",
      use: {
        ...devices["Desktop Chrome"],
        deviceScaleFactor: 2,
        launchOptions: base.projects?.[0]?.use?.launchOptions,
      },
    },
  ],
});
