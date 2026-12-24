import { test } from "node:test";
import assert from "node:assert/strict";
import { Board, Project } from "../src/board.ts";
test("compact view preserves backlog and order", () => {
  const b = Board.examples(),
    all = b.projects.slice();
  b.compact = true;
  assert.deepEqual(b.cards("To Do"), all.slice(0, 4));
  b.compact = false;
  assert.deepEqual(b.cards("Backlog"), all.slice(0, 2));
});
test("soft limit allows extra cards and reordering", () => {
  const b = Board.examples(),
    [a, c] = b.projects;
  b.limits.Done = 1;
  b.move(a, "Done");
  b.move(c, "Done", a);
  b.move(a, "Done", c);
  assert.deepEqual(b.cards("Done").slice(-2), [a, c]);
  b.remove(c);
  assert.equal(b.cards("Done").length, 3);
});
test("snapshot restores progress and class behavior", () => {
  const b = Board.examples();
  const copy = Board.read(JSON.stringify(b));
  assert.deepEqual(copy, b);
  assert.equal(copy.cards("Done")[0].completed, 2);
});
test("reject invalid snapshots", () => {
  for (const bad of [
    { version: 2 },
    { limits: { Done: -1 } },
    { projects: [new Project()] },
    { projects: [new Project({ title: "x", due: "2026-02-31" })] },
  ]) {
    assert.throws(() => Board.read(JSON.stringify({ ...new Board(), ...bad })));
  }
});
import { EntryRules } from "../src/board.ts";
test("past dates can be retained or cleared but never assigned", () => {
  const old = new Project({ due: "2000-01-01", status: "Done" });
  assert.equal(EntryRules.valid({ ...old }, old), true);
  assert.equal(EntryRules.valid({ ...old, due: "2001-01-01" }, old), false);
  assert.equal(EntryRules.valid({ ...old, due: "" }, old), true);
  assert.equal(EntryRules.valid(new Project({ status: "Done" })), false);
  assert.equal(EntryRules.valid(new Project({ status: "In Progress" })), false);
});
test("project ranges survive file import and old boards keep blank starts", () => {
  const b = new Board();
  b.projects.push(
    new Project({ title: "Launch", start: "2028-02-29", due: "2028-03-02" }),
  );
  const snapshot = JSON.parse(JSON.stringify(b));
  assert.deepEqual(Board.read(JSON.stringify(snapshot)), b);
  snapshot.projects[0].start = "2028-03-03";
  assert.throws(() => Board.read(JSON.stringify(snapshot)));
  delete snapshot.projects[0].start;
  assert.equal(Board.read(JSON.stringify(snapshot)).projects[0].start, "");
});
import { Period } from "../src/period.ts";
test("calendar periods cross month, year and daylight saving boundaries", () => {
  const week = new Period("2025-01-01", "Week");
  assert.equal(week.first, "2024-12-30");
  assert.equal(week.last, "2025-01-05");
  assert.equal(week.shift(1), "2025-01-06");
  assert.equal(new Period("2028-02-29", "Month").days.length, 29);
  assert.equal(new Period("2026-03-29", "Day").shift(1), "2026-03-30");
});
test("ISO week labels cross the year boundary", () => {
  const weeks = new Period("2027-01-01", "Week").consecutive(4);
  assert.deepEqual(
    weeks.map((w) => w.weekNumber),
    [53, 1, 2, 3],
  );
  assert.equal(weeks[0].first, "2026-12-28");
  assert.equal(weeks[1].first, "2027-01-04");
});
test("progress counts tasks and standalone projects exactly once", () => {
  const board = new Board();
  assert.equal(board.progress, 0);
  const project = new Project({ title: "Website" });
  project.addTask();
  project.addTask();
  project.tasks[0].status = "Done";
  board.projects.push(
    project,
    new Project({ title: "Review", status: "Done" }),
  );
  assert.equal(board.progress, 67);
});
