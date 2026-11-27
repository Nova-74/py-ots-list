import { defineConfig } from "@playwright/test"

const python = process.env.OTS_PYTHON ?? "python"
const baseURL = "http://127.0.0.1:8766"

export default defineConfig({
  testDir: "./e2e",
  use: { baseURL, trace: "retain-on-failure" },
  webServer: { command: `"${python}" ../backend/tests/browser_server.py`, url: baseURL + "/healthz", timeout: 60_000 },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
})
