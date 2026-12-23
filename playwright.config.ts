import { defineConfig } from "@playwright/test";

// Another port lets two people, or two agents, test at the same time. With
// E2E_URL the tests use a server that runs already, such as `npm run dev:fake`.
const port = Number(process.env.E2E_PORT ?? 1431);
const running = process.env.E2E_URL;
const url = running ?? `http://127.0.0.1:${port}`;
const out = `dist-fake/${port}`;

/** The UI with the fake API. Edge is the engine behind the app's own window on Windows. */
export default defineConfig({
  testDir: "e2e",
  outputDir: `test-results/${port}`,
  fullyParallel: true,
  workers: 4,
  reporter: "list",
  timeout: 20_000,
  use: {
    baseURL: url,
    channel: "msedge",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  // A built copy loads far faster than the dev server and is closer to what ships.
  webServer: running ? undefined : {
    command: `npx vite build --mode fake --outDir ${out} --logLevel warn && npx vite preview --outDir ${out} --host 127.0.0.1 --port ${port} --strictPort`,
    url,
    reuseExistingServer: false,
  },
});
