import { test, expect } from "@playwright/test";
test("schedule across leap day, tasks, editing, board isolation and reload", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2028, 1, 14, 12));
  await page.goto("/");
  await page.getByText("Personal board", { exact: true }).click();
  const view = (name) =>
    page.locator(".views").getByRole("button", { name }).click();
  await view("Gantt");
  await page.getByRole("button", { name: "Set dates" }).first().click();
  await page.getByLabel("Start date").fill("12/02/2028");
  await page.getByLabel("Due date").first().fill("04/03/2028");
  await page.getByLabel("Due date").nth(1).fill("29/02/2028");
  await page.getByText("Save changes").click();
  await expect(page.locator(".bar")).toHaveCSS("grid-column-start", "12");
  await expect(page.locator(".bar")).toHaveCSS("grid-column-end", "30");
  await expect(page.locator(".milestone")).toHaveCount(1);
  await page.getByLabel("Show tasks").uncheck();
  await expect(page.locator(".milestone")).toHaveCount(0);
  await page.getByLabel("Show tasks").check();
  await page.locator(".schedule").getByLabel("Next month").click();
  await expect(page.locator(".bar")).toHaveCSS("grid-column-end", "5");
  await view("Calendar");
  await expect(page.locator('[data-date="2028-03-04"]')).toContainText(
    "Home office refresh",
  );
  await page.locator(".schedule").getByLabel("Previous month").click();
  await page.locator('[data-date="2028-02-29"] > button').click();
  await expect(page.getByLabel("Task title").first()).toBeFocused();
  await page.getByLabel("Task title").first().fill("Measure desk");
  await page.getByText("Save changes").click();
  await expect(page.locator('[data-date="2028-02-29"]')).toContainText(
    "Measure desk",
  );
  await page.getByText("Boards", { exact: true }).click();
  await page.locator(".newTile").click();
  await page.getByLabel("Board name").fill("Work");
  await page.getByRole("dialog").getByText("Save", { exact: true }).click();
  await view("Calendar");
  await expect(page.locator(".monthDay > button")).toHaveCount(0);
  await page.reload();
  await page.getByText("Personal board", { exact: true }).click();
  await view("Gantt");
  await expect(page.locator(".bar")).toHaveCount(1);
  await page.setViewportSize({ width: 360, height: 800 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await view("Kanban");
  await expect(page.locator("article")).toHaveCount(8);
});
test("invalid range keeps editor open", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Personal board", { exact: true }).click();
  await page.getByText("New project").click();
  await page.getByLabel("Project title").fill("Example");
  await page.getByLabel("Start date").fill("02/03/2099");
  await page.getByLabel("Due date").fill("01/03/2099");
  page.once("dialog", (d) => d.accept());
  await page.getByText("Create project").click();
  await expect(page.getByLabel("Project title")).toBeVisible();
  await expect(page.locator("article")).toHaveCount(8);
});
test("Kanban stays unfiltered before and after calendar drill-down", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2028, 1, 29, 12));
  await page.goto("/");
  await page.getByText("Personal board", { exact: true }).click();
  const choose = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.getByText("Reading list", { exact: true }).click();
  await page.getByLabel("Start date").fill("28/02/2028");
  await page.getByLabel("Due date").first().fill("02/03/2028");
  await choose("Save changes");
  await page.getByText("Plan Japan trip", { exact: true }).click();
  await page.getByLabel("Due date").nth(1).fill("03/03/2028");
  await choose("Save changes");
  await page.getByTitle("Set To Do WIP limit").click();
  await page.getByRole("spinbutton").fill("1");
  await choose("Apply");
  await expect(page.locator(".periodTools")).toHaveCount(0);
  await expect(page.locator(".over")).toContainText("2 / 1");
  await choose("Calendar");
  await choose("Week");
  await expect(page.locator(".monthDay")).toHaveCount(7);
  await expect(page.locator('[data-date="2028-03-01"]')).toContainText(
    "Ongoing",
  );
  await choose("Next week");
  await expect(page.locator(".monthDay > button")).toHaveCount(0);
  await choose("Today");
  await choose("Gantt");
  await expect(page.locator(".bar")).toHaveCSS("grid-column-end", "5");
  await expect(page.locator(".dayNumber")).toHaveCount(7);
  await choose("Calendar");
  await page.locator('[data-date="2028-03-01"] time button').click();
  await expect(page.locator(".monthDay")).toHaveCount(1);
  await expect(page.locator(".monthDay")).toContainText("Reading list");
  await choose("Next day");
  await expect(page.locator(".monthDay")).toContainText("Due date");
  await choose("Month");
  await expect(page.locator(".monthDay")).toHaveCount(31);
  await choose("Kanban");
  await expect(page.locator(".periodTools")).toHaveCount(0);
  await expect(page.locator(".over")).toHaveText("2 / 1");
  await expect(page.locator("article")).toHaveCount(8);
});
test("Gantt zoom keeps exact dates and leaves calendar and Kanban controls intact", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2027, 0, 1, 12));
  await page.goto("/");
  await page.getByText("Personal board", { exact: true }).click();
  const choose = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByText("Weekly overview")).toHaveCount(0);
  await page.getByText("Reading list", { exact: true }).click();
  await page.getByLabel("Start date").fill("28/12/2026");
  await page.getByLabel("Due date").first().fill("05/01/2027");
  await page.getByLabel("Due date").nth(1).fill("12/01/2027");
  await choose("Save changes");
  await choose("Gantt");
  await choose("Week");
  const count = page.getByLabel("Visible range");
  await expect(count).toHaveValue("4");
  await expect(page.locator(".grouped b")).toHaveText([
    "Wk 53",
    "Wk 1",
    "Wk 2",
    "Wk 3",
  ]);
  await expect(page.locator(".bar")).toHaveCSS("grid-column-end", "17");
  await expect(page.locator(".milestone")).toHaveCSS("grid-column-start", "16");
  await count.selectOption("8");
  await expect(page.locator(".grouped")).toHaveCount(8);
  await choose("Next week");
  await expect(page.locator(".grouped b").first()).toHaveText("Wk 1");
  await page.locator(".grouped button").first().click();
  await expect(page.locator(".dayNumber")).toHaveCount(7);
  await choose("Today");
  await choose("Month");
  await count.selectOption("6");
  await expect(page.locator(".grouped")).toHaveCount(6);
  await expect(page.locator(".bar")).toHaveCSS("grid-column-end", "13");
  await choose("Day");
  await count.selectOption("14");
  await expect(page.locator(".dayNumber")).toHaveCount(14);
  await choose("Calendar");
  await expect(count).toHaveCount(0);
  await expect(page.locator(".monthDay")).toHaveCount(31);
  await choose("Kanban");
  await expect(page.locator(".column")).toHaveCount(4);
  await expect(page.locator("article")).toHaveCount(8);
});
