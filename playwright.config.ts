import { defineConfig, devices } from "@playwright/test";

const url = "http://127.0.0.1:3100";
export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  outputDir: process.env.RIGPILOT_OWNER_E2E_FIXTURE
    ? ".rigpilot/owner-e2e-results"
    : "test-results",
  use: {
    baseURL: url,
    trace: "retain-on-failure",
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.RIGPILOT_OWNER_E2E_FIXTURE
    ? undefined
    : {
        command: "npm run start -- --hostname 127.0.0.1 --port 3100",
        url: url + "/api/health",
        reuseExistingServer: false,
      },
});
