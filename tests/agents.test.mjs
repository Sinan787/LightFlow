import test from "node:test";
import assert from "node:assert/strict";
import { Project } from "../src/board.ts";
import { agentResult, agentPrompt } from "../src/agent.ts";
import { args, execute, executable } from "../desktop/agents.cjs";

test("single task context and board change scope", () => {
  const project = new Project({ title: "private project" });
  project.tasks.push(
    new Project({ title: "public" }),
    new Project({ title: "private task" }),
  );
  const prompt = agentPrompt(project, 0, "do it", false);
  assert.ok(prompt.includes("public"));
  assert.ok(!prompt.includes("private"));
  const reply = (target) =>
    JSON.stringify({
      summary: "ok",
      changes: [{ target, field: "status", value: "Done" }],
      newTasks: [],
    });
  assert.ok(agentResult(project, 0, reply("task-2")).invalid);
  assert.ok(agentResult(project, 0, reply("project")).invalid);
  const r = agentResult(project, 0, reply("task-1"));
  assert.equal(project.tasks[0].status, "To Do");
  r.revision.apply(project);
  assert.equal(project.tasks[0].status, "Done");
  assert.equal(project.tasks[1].status, "To Do");
});
test("CLI launch uses stdin and can be stopped", async () => {
  assert.equal(executable("../node"), undefined);
  assert.ok(args("codex", false).includes("read-only"));
  assert.ok(args("claude", false).includes("dontAsk"));
  assert.ok(args("codex", true).includes("workspace-write"));
  assert.ok(!args("claude", true).join(" ").includes("Bash"));
  const c = new AbortController();
  const text = "line 1\n$(echo hello) && '";
  assert.deepEqual(
    await execute(
      process.execPath,
      ["-e", "process.stdin.pipe(process.stdout)"],
      process.cwd(),
      text,
      c.signal,
    ),
    { text },
  );
  const waiting = execute(
    process.execPath,
    ["-e", "setInterval(()=>{},1000)"],
    process.cwd(),
    "test",
    c.signal,
  );
  c.abort();
  assert.deepEqual(await waiting, { error: "failed" });
});

import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";

test("Finder launch discovers both CLI layouts without a shell PATH", (t) => {
  const home = mkdtempSync(join(tmpdir(), "lf-discovery-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const options = {
    home,
    platform: "darwin",
    arch: "arm64",
    dirs: [],
    applications: home,
  };
  const find = (id) => executable(id, options);
  const install = (relative) => {
    const file = join(home, relative);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, "", { mode: 0o755 });
    return file;
  };
  assert.equal(find("codex"), undefined);
  assert.equal(find("claude"), undefined);
  const ext = ".vscode/extensions/";
  install(ext + "openai.chatgpt-26.9.4-darwin-arm64/bin/macos-aarch64/codex");
  const current = install(
    ext + "openai.chatgpt-26.12.1-darwin-arm64/bin/macos-aarch64/codex",
  );
  assert.equal(find("codex"), current);
  const intel = install(
    ext + "openai.chatgpt-26.12.1-darwin-x64/bin/macos-x86_64/codex",
  );
  assert.equal(executable("codex", { ...options, arch: "x64" }), intel);
  const claude = install(
    ext +
      "anthropic.claude-code-2.1.1-darwin-arm64/resources/native-binary/claude",
  );
  assert.equal(find("claude"), claude);
  const native = install(".local/bin/claude");
  options.dirs = [dirname(native)];
  assert.equal(find("claude"), native);
});
