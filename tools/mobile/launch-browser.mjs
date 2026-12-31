// The installed Chromium is optional. Every other engine uses the Playwright binary.
export function launchBrowser(engine) {
  const executablePath = engine.name() === "chromium" && process.env.CHROMIUM_PATH;
  return engine.launch(executablePath ? { executablePath } : {});
}
