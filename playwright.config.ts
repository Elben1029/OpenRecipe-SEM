import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45000,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:8795",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: process.env.PW_SKIP_WEBSERVER
    ? undefined
    : {
        command:
          "npx wrangler dev --config dist/server/wrangler.json --persist-to .wrangler/state --port 8795 --ip 127.0.0.1",
        url: "http://127.0.0.1:8795/api/health",
        reuseExistingServer: !process.env.CI,
        timeout: 60000,
        env: {
          ...process.env,
          XDG_CONFIG_HOME: path.resolve(import.meta.dirname, ".wrangler/xdg"),
        },
      },
});
