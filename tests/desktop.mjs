import { createServer } from "node:http";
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
    const calls = [];
    const server = createServer(async (req, res) => {
      let body = "";
      for await (const part of req) body += part;
      calls.push({
        url: req.url,
        auth: req.headers.authorization,
        body: body && JSON.parse(body),
      });
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify(
          req.method === "GET"
            ? { data: [{ id: "org/model" }] }
            : {
                choices: [
                  {
                    message: { content: "Local response" },
                    finish_reason: "stop",
                  },
                ],
              },
        ),
      );
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const base = "http://127.0.0.1:" + server.address().port + "/v1";
      await page
        .getByRole("button", { name: "Assistant", exact: true })
        .click();
      await page
        .locator(".assistant")
        .getByLabel("AI provider")
        .selectOption("Compatible");
      await page.getByLabel("Base URL").fill(base);
      await page.getByLabel("API key").fill("fake-key");
      await page.getByText("Test connection").click();
      await page.getByText("Connected", { exact: true }).waitFor();
      assert.equal(
        await page.locator("#apiModels option").first().getAttribute("value"),
        "org/model",
      );
      await page.getByLabel("Base URL").fill(base + "/");
      assert.equal(await page.getByLabel("API key").inputValue(), "");
      await page.getByLabel("Model ID").fill("org/model");
      await page.keyboard.press("Escape");
      await page.locator(".assistant textarea").fill("test");
      await page.locator(".assistant textarea").press("Enter");
      await page
        .locator(".cloudReview")
        .getByText(base + "/chat/completions", { exact: true })
        .waitFor();
      assert.equal(calls.length, 1);
      await page.locator(".cloudReview .primary").click();
      await page.getByRole("log").getByText("Local response").waitFor();
      assert.equal(calls.length, 2);
      assert.equal(calls[0].auth, "Bearer fake-key");
      assert.equal(calls[1].auth, undefined);
      assert.equal(calls[1].url, "/v1/chat/completions");
      assert.deepEqual(Object.keys(calls[1].body).sort(), [
        "max_tokens",
        "messages",
        "model",
      ]);
      assert.equal(calls[1].body.model, "org/model");
      console.log("Compatible API passed local HTTP test");
    } finally {
      server.closeAllConnections();
      server.close();
    }
    if (process.env.LIGHTFLOW_TEST_MODEL) {
      await page.locator(".gear").click();
      await page
        .locator(".settings")
        .getByLabel("AI provider")
        .selectOption("Ollama");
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
