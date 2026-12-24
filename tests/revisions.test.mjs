import { test } from "node:test";
import assert from "node:assert/strict";
import { Project } from "../src/board.ts";
import { Revision } from "../src/proposals.ts";

test("reject invalid edits atomically", () => {
  const project = new Project({ title: "Original" });
  const change = { target: "project", field: "title", value: "Edited" };
  for (const invalid of [
    change,
    { ...change, target: "task-9" },
    { ...change, field: "created" },
    { ...change, field: "status", value: "Unknown" },
    { ...change, field: "due", value: "2001-01-01" },
    { ...change, field: "due", value: "2099-02-31" },
    { ...change, field: "description", remove: true },
  ]) {
    assert.throws(() =>
      Revision.parse(project, { changes: [change, invalid], newTasks: [] }),
    );
    assert.equal(project.title, "Original");
  }
});
test("new tasks can be added alone, duplicates are excluded by default", () => {
  const project = new Project({ title: "Original" });
  project.addTask();
  project.tasks[0].title = "Plan";
  const next = { ...project.tasks[0], title: "Publish" };
  const revision = Revision.parse(project, {
    changes: [],
    newTasks: [{ ...next, title: "plan" }, next, next],
  });
  revision.apply(project);
  assert.deepEqual(
    project.tasks.map((t) => t.title),
    ["Plan", "Publish"],
  );
  for (const bad of [{ status: "Done" }, { due: "2000-01-01" }]) {
    assert.throws(() =>
      Revision.parse(project, { changes: [], newTasks: [{ ...next, ...bad }] }),
    );
  }
});
