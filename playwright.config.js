const { defineConfig } = require("@playwright/test");
module.exports = defineConfig({
  testDir: "tests",
  timeout: 15000,
  expect: { timeout: 3000 },
  use: {
    baseURL: "http://127.0.0.1:8137",
    launchOptions: process.env.CHROMIUM
      ? { executablePath: process.env.CHROMIUM }
      : {},
  },
  webServer: {
    command: "python3 -m http.server 8137 --bind 127.0.0.1",
    port: 8137,
  },
});
