import { test } from "node:test";
import assert from "node:assert/strict";
import { Board, Project } from "../src/board.ts";
import { ProjectPlanner, planningIntent, WorkWeek } from "../src/planning.ts";

function planner() {
  const p = new Project({ title: "Website" });
  for (const title of ["Design", "Code", "Done"]) {
    p.addTask();
    const t = p.tasks.at(-1);
    t.title = title;
    if (title === "Done") t.status = "Done";
  }
  return new ProjectPlanner(p);
}
const estimates = [
  { id: 1, hours: 6, after: [] },
  { id: 2, hours: 6, after: [] },
];
const friday = "2027-01-08";
const weekdays = { days: [1, 2, 3, 4, 5], hours: 8 };
test("parallel work shares a daily budget and skips non-working days", () => {
  const plan = planner();
  const result = plan.calculate(estimates, false, friday, weekdays);
  assert.deepEqual(
    result.map((r) => [r.start, r.due]),
    Array(3).fill([friday, "2027-01-11"]),
  );
  assert.equal(plan.project.due, "");
  assert.equal(plan.project.tasks[2].start, undefined);
  for (const { target, start, due } of result)
    Object.assign(target, { start, due });
  const board = new Board();
  board.projects.push(plan.project);
  assert.equal(
    Board.read(JSON.stringify(board)).projects[0].tasks[1].start,
    friday,
  );
});
test("dependencies, all seven default days, fixed dates and impossible deadlines", () => {
  const plan = planner();
  const deps = [
    { ...estimates[0], hours: 8 },
    { ...estimates[1], after: [1] },
  ];
  const week = new WorkWeek();
  assert.equal(week.hours, 8);
  assert.equal(
    plan.calculate(deps, false, friday, week)[2].start,
    "2027-01-09",
  );
  plan.project.due = friday;
  assert.throws(() => plan.calculate(deps, true, friday, week), /conflict/);
  plan.project.due = "2027-01-15";
  plan.tasks[1].start = "2027-01-12";
  const result = plan.calculate(deps, true, friday, week);
  assert.equal(result[2].start, "2027-01-12");
  assert.equal(result[0].due, "2027-01-15");
  assert.throws(
    () =>
      plan.calculate(
        [{ ...deps[0], after: [2] }, deps[1]],
        false,
        friday,
        week,
      ),
    /cycle/,
  );
});
test("retry only missing tasks and never accept a single project deadline", async () => {
  const plan = planner();
  const calls = [];
  const provider = {
    complete: async (_, __, lines) => {
      calls.push(JSON.parse(lines[0].content).estimateIds);
      return JSON.stringify({ estimates: [estimates[calls.length - 1]] });
    },
  };
  const result = await plan.suggest(
    provider,
    "test",
    "",
    false,
    new AbortController().signal,
  );
  assert.deepEqual(calls, [[1, 2], [2]]);
  assert.equal(result.length, 3);
  let n = 0;
  await assert.rejects(
    plan.suggest(
      {
        complete: async () => {
          n++;
          return '{"due":"2028-01-01"}';
        },
      },
      "test",
      "",
      false,
      new AbortController().signal,
    ),
    /incomplete/,
  );
  assert.equal(n, 3);
  assert.equal(plan.project.due, "");
  assert.ok(planningIntent("Mach eine realistische Zeitplanung"));
});
test("dependent work waits for a preserved deadline even with free capacity", () => {
  const plan = planner();
  plan.tasks[0].due = "2027-02-01";
  const result = plan.calculate(
    [estimates[0], { ...estimates[1], after: [1] }],
    true,
    friday,
    weekdays,
  );
  assert.equal(result[1].due, "2027-02-01");
  assert.equal(result[2].start, "2027-02-01");
});
test("completed task deadlines constrain imported boards and recalculated plans", () => {
  const plan = planner();
  plan.project.due = friday;
  plan.project.tasks[2].due = "2027-03-01";
  const board = new Board();
  board.projects.push(plan.project);
  assert.equal(Board.read(JSON.stringify(board)).projects[0].due, "2027-03-01");
  assert.equal(
    plan.calculate(estimates, false, friday, weekdays)[0].due,
    "2027-03-01",
  );
});
