import { defineConfig } from "@playwright/test";

/** The UI with the fake API. Edge is the engine behind the app's own window on Windows. */
export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  fullyParallel: true,
  workers: 4,
  reporter: "list",
  timeout: 20_000,
  use: {
    baseURL: "http://127.0.0.1:1431",
    channel: "msedge",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  // A built copy loads far faster than the dev server and is closer to what ships.
  webServer: {
    command: "npx vite build --mode fake --outDir dist-fake --logLevel warn && npx vite preview --outDir dist-fake --host 127.0.0.1 --port 1431 --strictPort",
    url: "http://127.0.0.1:1431",
    reuseExistingServer: false,
  },
});
