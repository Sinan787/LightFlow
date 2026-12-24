import test from "node:test";
import assert from "node:assert/strict";
import { OpenAIAdapter } from "../src/provider.ts";

test("structured cloud output matches the approved body, without forwarding extra fields", async (t) => {
  let preview;
  const provider = new OpenAIAdapter(async (body) => {
    preview = JSON.parse(body);
    return true;
  });
  provider.setKey("test");
  const fetch = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://api.openai.com/v1/chat/completions");
    assert.equal(init.redirect, "error");
    assert.equal(init.credentials, "omit");
    assert.deepEqual(JSON.parse(init.body), preview);
    assert.equal(preview.response_format.json_schema.strict, true);
    assert.equal(preview.response_format.json_schema.schema.$schema, undefined);
    assert.equal(preview.messages[1].private, undefined);
    return Response.json({
      choices: [{ finish_reason: "stop", message: { content: "{}" } }],
    });
  });
  await provider.complete(
    "gpt-4.1-mini",
    "system",
    [{ role: "user", content: "draft", private: "secret" }],
    new AbortController().signal,
    1400,
    { $schema: "test", type: "object" },
  );
  assert.equal(fetch.mock.callCount(), 1);
});

test("clearing a key invalidates pending approval", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => {
    throw Error("unexpected request");
  });
  const provider = new OpenAIAdapter(async () => {
    provider.setKey("");
    return true;
  });
  provider.setKey("test");
  await assert.rejects(
    provider.chat("gpt-4.1-mini", [], "English", new AbortController().signal),
    { name: "AbortError" },
  );
  assert.equal(fetch.mock.callCount(), 0);
});
