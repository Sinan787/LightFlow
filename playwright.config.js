export default {
  testMatch: "**/*.spec.mjs",
  use: {
    baseURL: "http://127.0.0.1:5182",
    launchOptions: { executablePath: process.env.BROWSER_PATH },
  },
  webServer: {
    command:
      "npm run dev -- --bypass-lock --host 127.0.0.1 --port 5182 --strictPort",
    url: "http://127.0.0.1:5182",
  },
};
