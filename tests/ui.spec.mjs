import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.getByText("Personal board", { exact: true }).click();
});
test("create, update progress, save and reopen", async ({ page }, info) => {
  await page.getByText("New project").click();
  await page.getByLabel("Project title").fill("Launch");
  await page.getByRole("dialog").getByText("Add task").click();
  await page.getByLabel("Task title").fill("Publish");
  for (const status of await page.getByLabel("Status").all())
    await expect(status.locator("option")).toHaveText(["Backlog", "To Do"]);
  await page.getByText("Create project").click();
  const card = page.locator("article").filter({ hasText: "Launch" });
  await card.click();
  await page.getByLabel("Status").last().selectOption("Done");
  await page.getByText("Save changes").click();
  await expect(card).toContainText("1/1");
  const download = page.waitForEvent("download");
  await page.keyboard.press("Control+s");
  const saved = await download;
  const file = info.outputPath(saved.suggestedFilename());
  await saved.saveAs(file);
  page.on("dialog", (d) => d.accept());
  await page.getByText("Boards", { exact: true }).click();
  await page.locator(".newTile").click();
  await page.getByLabel("Board name").fill("Work");
  await page.getByRole("dialog").getByText("Save", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Work" })).toBeVisible();
  await expect(card).toHaveCount(0);
  await page.locator("input[type=file]").setInputFiles(file);
  await expect(card).toBeVisible();
  await page.reload();
  await page.getByText("Personal board (2)", { exact: true }).click();
  await expect(card).toContainText("1/1");
});
test("switch layouts, move past limit and change theme", async ({ page }) => {
  await page.getByTitle("Switch layout").click();
  await expect(page.locator(".column")).toHaveCount(3);
  await page.getByTitle("Set Done WIP limit").click();
  await page.getByRole("spinbutton").fill("2");
  await page.keyboard.press("Enter");
  await page.locator("article").first().dragTo(page.locator(".column").last());
  await expect(page.locator(".over")).toHaveText("3 / 2");
  await page.locator(".gear").click();
  await page.getByLabel("Appearance").selectOption("Dark");
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.locator(".app")).toHaveClass(/Dark/);
});
test("double click rename and escape discards edits", async ({ page }) => {
  await page.getByText("Reading list").dblclick();
  await page.getByLabel("Project title").fill("Books");
  await page.keyboard.press("Enter");
  await page.getByText("Books", { exact: true }).click();
  await page.getByLabel("Project title").fill("Discard");
  await page.keyboard.press("Escape");
  await expect(page.getByText("Books", { exact: true })).toBeVisible();
});
test("reject past deadlines for both entry types", async ({ page }) => {
  await expect(page.locator(".column .add")).toHaveCount(2);
  await page.getByText("New project").click();
  await page.getByLabel("Project title").fill("Date check");
  await page.getByRole("dialog").getByText("Add task").click();
  await page.getByLabel("Task title").fill("First step");
  const dates = page.getByLabel("Due date", { exact: true });
  const today = await page.evaluate(() =>
    new Date().toLocaleDateString("sv-SE"),
  );
  for (const field of await dates.all()) {
    await field.fill("01/01/2000");
    await page.getByText("Create project").click();
    expect(await field.evaluate((el) => el.validity.customError)).toBe(true);
    await field.fill(today.split("-").reverse().join("/"));
  }
  await page.getByText("Create project").click();
  await expect(page.getByText("Date check")).toBeVisible();
});
test("hover, pin, toggle, rename, delete, undo and open task", async ({
  page,
}) => {
  const trigger = page.getByLabel("Tasks for Reading list");
  const panel = page.getByRole("dialog", { name: "Quick tasks" });
  await trigger.hover();
  await expect(panel).toBeVisible();
  await panel.hover();
  await page.mouse.move(0, 0);
  await expect(panel).toBeHidden();
  await trigger.click();
  await page.mouse.move(0, 0);
  await panel.getByRole("checkbox").first().check();
  await expect(trigger).toContainText("1/2");
  await panel.getByLabel("Rename Visit library").click();
  await panel.getByLabel("Quick task title").fill("Read");
  await page.keyboard.press("Enter");
  await panel.getByLabel("Delete Read").click();
  await expect(trigger).toContainText("1/1");
  await page.getByText("Undo").click();
  await trigger.click();
  await panel.getByText("Read", { exact: true }).click();
  await expect(page.getByLabel("Task title").last()).toBeFocused();
  await page.keyboard.press("Escape");
  await trigger.click();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
});
test("quick add and restore deleted project in place", async ({ page }) => {
  const trigger = page.getByLabel("Tasks for Learn film photography");
  await trigger.click();
  await page.getByLabel("Quick task title").fill("First roll");
  await page.keyboard.press("Enter");
  await expect(trigger).toContainText("0/1");
  await page.getByRole("heading", { name: "Personal board" }).click();
  await page.getByLabel("Actions for Learn film photography").click();
  await page.getByText("Delete", { exact: true }).click();
  await expect(trigger).toHaveCount(0);
  await page.getByText("Undo").click();
  await expect(page.locator("article").nth(1)).toContainText(
    "Learn film photography",
  );
  await page.reload();
  await page.getByText("Personal board", { exact: true }).click();
  await expect(trigger).toContainText("0/1");
});
test("cancel and confirm board deletion including starter board", async ({
  page,
}) => {
  await page.getByText("Boards", { exact: true }).click();
  await page.locator(".newTile").click();
  await page.getByLabel("Board name").fill("Keep");
  await page.getByRole("dialog").getByText("Save", { exact: true }).click();
  await page.getByText("Boards", { exact: true }).click();
  const menu = page.getByLabel("Board options · Personal board");
  await menu.click();
  const remove = page.getByLabel("Delete board Personal board");
  page.once("dialog", (d) => d.dismiss());
  await remove.click();
  await expect(remove).toHaveCount(1);
  await menu.click();
  page.once("dialog", (d) => d.accept());
  await remove.click();
  await page.reload();
  await expect(remove).toHaveCount(0);
  await expect(page.getByText("Keep", { exact: true })).toBeVisible();
});
for (const [code, home, stage, create, title, submit, tasks] of [
  [
    "tr",
    "Panolarım",
    "Yapılacaklar",
    "Yeni proje",
    "Proje başlığı",
    "Proje oluştur",
    "Görevler",
  ],
  [
    "de",
    "Meine Boards",
    "Zu erledigen",
    "Neues Projekt",
    "Projekttitel",
    "Projekt erstellen",
    "Aufgaben",
  ],
  [
    "fr",
    "Mes tableaux",
    "À faire",
    "Nouveau projet",
    "Titre du projet",
    "Créer le projet",
    "Tâches",
  ],
  [
    "es",
    "Mis tableros",
    "Por hacer",
    "Nuevo proyecto",
    "Título del proyecto",
    "Crear proyecto",
    "Tareas",
  ],
  [
    "en",
    "My boards",
    "To Do",
    "New project",
    "Project title",
    "Create project",
    "Tasks",
  ],
]) {
  test(
    "language persists and keeps workflow values: " + code,
    async ({ page }) => {
      await page.locator(".gear").click();
      await page.locator(".language").selectOption(code);
      await page.keyboard.press("Escape");
      await expect(page.locator(".locale span")).toHaveText(code.toUpperCase());
      await expect(page.locator("html")).toHaveAttribute("lang", code);
      await expect(
        page.locator(".column").nth(1).locator("header b"),
      ).toHaveText(stage);
      await page.locator(".summary").first().click();
      await expect(page.locator(".quick b")).toHaveText(tasks);
      await page.keyboard.press("Escape");
      await page.getByText(create, { exact: true }).click();
      await page.getByLabel(title, { exact: true }).fill("München · Été");
      await page.getByText(submit, { exact: true }).click();
      await page.reload();
      await expect(page.getByRole("heading", { level: 2 })).toHaveText(home);
      await page.getByText("Personal board", { exact: true }).click();
      await page.locator(".gear").click();
      await page.locator(".language").selectOption("en");
      await page.keyboard.press("Escape");
      await expect(page.locator(".column").nth(1)).toContainText(
        "München · Été",
      );
    },
  );
}
test("date format persists independently of language and stored dates", async ({
  page,
}) => {
  await page.getByText("New project").click();
  await page.getByLabel("Project title").fill("Deadline");
  await page.getByLabel("Due date").fill("23/01/2099");
  await page
    .getByText("Add task", { exact: true })
    .filter({ visible: true })
    .last()
    .click();
  await page.getByLabel("Task title").fill("Milestone");
  await page.getByLabel("Due date").last().fill("24/02/2099");
  await page.getByText("Create project").click();
  const card = page.locator("article").filter({ hasText: "Deadline" });
  await expect(card).toContainText("24/02/2099");
  await page.locator(".gear").click();
  await page.locator(".language").selectOption("de");
  await page.keyboard.press("Escape");
  await expect(card).toContainText("24/02/2099");
  await page.locator(".gear").click();
  await page.locator(".language").selectOption("en");
  await page.keyboard.press("Escape");
  for (const [format, expected] of [
    ["DD/MM/YYYY", "24/02/2099"],
    ["MM/DD/YYYY", "02/24/2099"],
    ["YYYY-MM-DD", "2099-02-24"],
    ["DD.MM.YYYY", "24.02.2099"],
  ]) {
    await page.locator(".gear").click();
    await page.getByLabel("Date format").selectOption(format);
    await page.keyboard.press("Escape");
    await expect(card).toContainText(expected);
  }
  await page.locator(".gear").click();
  await page.locator(".language").selectOption("fr");
  await page.keyboard.press("Escape");
  await page.reload();
  await page.getByText("Personal board", { exact: true }).click();
  await expect(card).toContainText("24.02.2099");
  await page.getByText("Deadline", { exact: true }).click();
  await expect(
    page.locator(".projectFields .dateEntry input").last(),
  ).toHaveValue("24.02.2099");
  await expect(page.locator(".dateEntry input").last()).toHaveValue(
    "24.02.2099",
  );
  await page.keyboard.press("Escape");
  await page.locator(".gear").click();
  await page.getByLabel("Format de date").selectOption("DD/MM/YYYY");
  await page.keyboard.press("Escape");
  await expect(card).toContainText("24/02/2099");
});
test("date format list has unique examples and migrates the former default", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("dateFormat", "auto"));
  await page.reload();
  const select = page.getByLabel("Date format");
  await expect(select).toHaveValue("DD/MM/YYYY");
  await expect(select.locator("option")).toHaveText([
    "31/12/2026",
    "31.12.2026",
    "12/31/2026",
    "2026-12-31",
  ]);
});
for (const [lang, today, next, clear] of [
  ["tr", "Bugün", "Sonraki ay", "Temizle"],
  ["de", "Heute", "Nächster Monat", "Löschen"],
  ["en", "Today", "Next month", "Clear"],
  ["fr", "Aujourd’hui", "Mois suivant", "Effacer"],
  ["es", "Hoy", "Mes siguiente", "Borrar"],
]) {
  test("calendar uses " + lang + " for both date fields", async ({ page }) => {
    await page.clock.setFixedTime(new Date(2028, 1, 14, 12));
    await page.locator(".gear").click();
    await page.locator(".language").selectOption(lang);
    await page.keyboard.press("Escape");
    await page.locator(".heading .primary").click();
    await page.locator("dialog form > header").nth(1).locator("button").click();
    for (const field of await page.locator(".dateField").all()) {
      await field.locator(".dateEntry button").click();
      const calendar = field.locator(".calendar");
      await expect(calendar).toBeVisible();
      await expect(calendar.locator("header b")).toHaveText(
        new Date(2028, 1, 1).toLocaleDateString(lang, {
          month: "long",
          year: "numeric",
        }),
      );
      await expect(calendar.locator(".days span").first()).toHaveText(
        new Date(2028, 1, 14).toLocaleDateString(lang, { weekday: "short" }),
      );
      const yesterday = calendar.locator('[data-day="2028-02-13"]');
      if (await field.evaluate((el) => el.classList.contains("startField")))
        await expect(yesterday).toBeEnabled();
      else await expect(yesterday).toBeDisabled();
      await calendar.getByLabel(next).click();
      await calendar.locator('[data-day="2028-03-01"]').click();
      await expect(field.locator("input")).toHaveValue("01/03/2028");
      await field.locator(".dateEntry button").click();
      await calendar.getByText(today, { exact: true }).click();
      await expect(field.locator("input")).toHaveValue("14/02/2028");
      await field.locator(".dateEntry button").click();
      await calendar.getByText(clear, { exact: true }).click();
      await expect(field.locator("input")).toHaveValue("");
    }
  });
}
test("settings only discovers models on request and keeps preference", async ({
  page,
}) => {
  const requests = [];
  await page.route("http://127.0.0.1:11434/**", (route) => {
    requests.push([
      route.request().url(),
      route.request().method(),
      route.request().postData(),
    ]);
    return route.fulfill({
      json: { models: [{ name: "qwen3.5:9b" }, { name: "hidden:cloud" }] },
    });
  });
  await page.locator(".gear").click();
  expect(requests).toEqual([]);
  await page.getByText("Test connection").click();
  const select = page.getByRole("combobox", { name: "Model", exact: true });
  await expect(select.locator("option")).toHaveCount(2);
  await select.selectOption("qwen3.5:9b");
  await page.reload();
  await page.locator(".gear").click();
  await expect(page.getByText("Saved model · qwen3.5:9b")).toBeVisible();
  expect(requests).toEqual([["http://127.0.0.1:11434/api/tags", "GET", null]]);
});
if (process.env.LIGHTFLOW_TEST_MODEL) {
  test("local Ollama discovery from the browser", async ({ page }) => {
    await page.locator(".gear").click();
    await page.getByText("Test connection").click();
    await expect(page.getByText("Connected", { exact: true })).toBeVisible();
    await page
      .getByRole("combobox", { name: "Model", exact: true })
      .selectOption(process.env.LIGHTFLOW_TEST_MODEL);
  });
}

test("display preferences scale the board and persist across reloads", async ({
  page,
}) => {
  const stage = page.locator(".stage1").first();
  const color = () => stage.evaluate((el) => getComputedStyle(el).color);
  const size = () =>
    page
      .locator(".column header b")
      .first()
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const initial = await size();
  const colors = new Set([await color()]);
  await page.locator(".gear").click();
  const profile = page.getByLabel("Color profile");
  const font = page.getByLabel("Font size");
  for (const name of ["deuteranopia", "protanopia", "tritanopia", "contrast"]) {
    await profile.selectOption(name);
    colors.add(await color());
  }
  expect(colors.size).toBe(5);
  await font.selectOption("200");
  expect(await size()).toBe(initial * 2);
  await page.reload();
  await page.setViewportSize({ width: 375, height: 720 });
  await page.locator(".gear").click();
  await expect(profile).toHaveValue("contrast");
  await expect(font).toHaveValue("200");
  expect(
    await page
      .locator(".settings")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await font.selectOption("100");
  await profile.selectOption("standard");
});
test("the project deadline cannot precede any task deadline", async ({
  page,
}) => {
  await page.getByText("Reading list", { exact: true }).click();
  const dates = page.getByLabel("Due date", { exact: true });
  await dates.last().fill("11/06/2099");
  await expect(dates.first()).toHaveValue("11/06/2099");
  await dates.nth(1).fill("15/06/2099");
  await dates.first().fill("01/06/2099");
  await expect(dates.first()).toHaveValue("15/06/2099");
  await page.locator(".projectFields .dateEntry button").last().click();
  await expect(page.locator('[data-day="2099-06-14"]:visible')).toBeDisabled();
  await page.keyboard.press("Escape");
  await dates.first().fill("20/06/2099");
  await dates.last().fill("18/06/2099");
  await expect(dates.first()).toHaveValue("20/06/2099");
});
test("dashboard greeting, favorites, board styling, search and independent copies", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2027, 4, 10, 9, 0));
  await page.goto("/");
  await expect(page.locator(".welcome h1")).toHaveText("Good morning");
  const thought = await page.locator(".welcome p").textContent();
  await page.clock.setFixedTime(new Date(2027, 4, 10, 19, 0));
  await page.reload();
  await expect(page.locator(".welcome h1")).toHaveText("Good evening");
  await expect(page.locator(".welcome p")).not.toHaveText(thought);
  await page.locator(".newTile").click();
  await page.getByLabel("Board name").fill("Garden");
  await page.getByTitle("Rocket", { exact: true }).click();
  await page.getByTitle("Ocean", { exact: true }).click();
  await page.getByRole("dialog").getByText("Save", { exact: true }).click();
  await page.getByText("Boards", { exact: true }).click();
  await page.getByLabel("Favorites · Garden").click();
  await page.reload();
  await expect(
    page.locator(".library").first().locator(".boardTile"),
  ).toHaveAttribute("data-color", "Ocean");
  await expect(
    page.locator(".library").first().locator(".lucide-rocket"),
  ).toHaveCount(1);
  await page.getByLabel("Search boards").fill("GAR");
  await expect(page.locator(".boardTile")).toHaveCount(1);
  await page.getByLabel("Board options · Garden").click();
  await page.getByText("Duplicate", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Garden (2)" })).toBeVisible();
  await page.getByText("Boards", { exact: true }).click();
  await page.setViewportSize({ width: 375, height: 720 });
  await page.getByLabel("Search boards").fill("missing");
  await expect(page.getByText("No boards found")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
