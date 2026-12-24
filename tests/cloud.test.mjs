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

test("compatible API keeps custom IDs, allows keyless loopback and clears keys on endpoint changes", async (t) => {
  const p = new OpenAIAdapter(async () => true, true);
  const signal = new AbortController().signal;
  for (const invalid of [
    "http://example.org/v1",
    "file:///tmp",
    "https://user:secret@example.com",
    "https://example.com/v1?key=x",
    "https://example.com/#test",
  ]) {
    p.setEndpoint(invalid);
    assert.equal(p.ready, false);
  }
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ url, init });
    return Response.json({ data: [{ id: "org/model" }] });
  });
  p.setEndpoint("https://example.org/proxy/v1/");
  p.setKey("secret");
  assert.deepEqual(await p.listModels(signal), ["org/model"]);
  p.setEndpoint("http://localhost:1234/v1/chat/completions");
  await p.listModels(signal);
  assert.equal(calls[0].url, "https://example.org/proxy/v1/models");
  assert.equal(calls[0].init.headers.Authorization, "Bearer secret");
  assert.equal(calls[1].url, "http://localhost:1234/v1/models");
  assert.equal(calls[1].init.headers.Authorization, undefined);
  assert.equal(calls[1].init.redirect, "error");
});
