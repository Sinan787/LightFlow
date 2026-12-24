import { _electron as electron } from "playwright";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const profile = await mkdtemp(join(tmpdir(), "lightflow-test-"));
const executablePath = process.env.LIGHTFLOW_BINARY;
async function launch() {
  const app = await electron.launch({
    executablePath,
    args: [...(executablePath ? [] : ["."]), "--user-data-dir=" + profile],
    timeout: 20000,
  });
  try {
    const page = await app.firstWindow({ timeout: 10000 });
    page.setDefaultTimeout(6000);
    await page.locator(".home").waitFor();
    assert.equal(page.url(), "app://lightflow/index.html");
    assert.equal(await page.evaluate(() => typeof window.require), "undefined");
    assert.equal(
      await page.evaluate(() => typeof window.lightflowAgent?.run),
      "function",
    );
    assert.equal(
      await page.evaluate(
        async () =>
          (await window.lightflowAgent.run("unknown", "test", false)).error,
      ),
      "missing",
    );
    return { app, page };
  } catch (e) {
    await app.close();
    throw e;
  }
}
try {
  const { app, page } = await launch();
  try {
    await page.locator(".newTile").click();
    await page.getByLabel("Board name").fill("Offline test");
    await page.getByRole("dialog").getByText("Save", { exact: true }).click();
    await page.getByText("New project").click();
    await page.getByLabel("Project title").fill("Native project");
    await page.getByText("Create project").click();
    await page.getByText("Native project", { exact: true }).waitFor();
    if (process.env.LIGHTFLOW_TEST_MODEL) {
      await page.locator(".gear").click();
      await page.getByText("Test connection").click();
      await page.getByText("Connected", { exact: true }).waitFor();
    }
  } finally {
    await app.close();
  }
  const restarted = await launch();
  try {
    await restarted.page.getByText("Offline test", { exact: true }).click();
    await restarted.page.getByText("Native project", { exact: true }).waitFor();
    console.log("Desktop launch, board creation and restart passed.");
  } finally {
    await restarted.app.close();
  }
} finally {
  await rm(profile, { recursive: true, force: true });
}
