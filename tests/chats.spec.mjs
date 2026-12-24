import { test, expect } from "@playwright/test";

async function open(page) {
  await page.goto("/");
  await page.getByText("Personal board", { exact: true }).click();
  await page.getByRole("button", { name: "Assistant" }).click();
}
async function send(page, text) {
  await page.getByLabel("Message", { exact: true }).fill(text);
  await page.getByRole("button", { name: "Send", exact: true }).click();
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("model:Ollama", "qwen3.5:9b"),
  );
});
async function mock(page, disabled = true) {
  const calls = [];
  await page.route("http://127.0.0.1:11434/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/status")
      return route.fulfill({ json: { cloud: { disabled } } });
    if (path === "/api/tags")
      return route.fulfill({ json: { models: [{ name: "qwen3.5:9b" }] } });
    const body = route.request().postDataJSON();
    if (body.options.num_predict === 32)
      return route.fulfill({
        json: {
          message: { role: "assistant", content: "Short topic summary" },
        },
      });
    calls.push(body.messages);
    return route.fulfill({
      json: {
        message: { role: "assistant", content: "Answer " + calls.length },
      },
    });
  });
  return calls;
}
test("new threads, history, deletion, and board separation", async ({
  page,
}) => {
  const calls = await mock(page);
  await open(page);
  const log = page.getByRole("log");
  await send(page, "First topic");
  await expect(log).toContainText("Answer 1");
  await send(page, "Continue");
  await expect(log).toContainText("Answer 2");
  expect(calls[1][1].content).toBe("First topic");
  await page.getByText("New chat", { exact: true }).click();
  await send(page, "Second topic");
  await expect(log).toContainText("Answer 3");
  expect(calls[2].length).toBe(2);
  await page.getByText("Boards", { exact: true }).click();
  await page.locator(".newTile").click();
  await page.getByLabel("Board name").fill("Other");
  await page.getByRole("dialog").getByText("Save", { exact: true }).click();
  await expect(log).toBeEmpty();
  await open(page);
  await expect(log).toContainText("Second topic");
  await page.getByLabel("Chats", { exact: true }).selectOption({ index: 1 });
  await expect(log).toContainText("Answer 2");
  page.once("dialog", (d) => d.dismiss());
  await page.getByLabel("Delete chat").click();
  await expect(log).toContainText("Answer 2");
  page.on("dialog", (d) => d.accept());
  await page.getByLabel("Delete chat").click();
  await expect(log).toContainText("Answer 3");
  await open(page);
  await expect(
    page.getByLabel("Chats", { exact: true }).locator("option"),
  ).toHaveCount(1);
  await page.getByLabel("Delete chat").click();
  await expect(log).toBeEmpty();
  await open(page);
  await expect(log).toBeEmpty();
});
test("history off removes browser copies and retains session only", async ({
  page,
}) => {
  await mock(page);
  await open(page);
  await send(page, "private");
  await expect(page.getByRole("log")).toContainText("Answer 1");
  page.on("dialog", (d) => d.accept());
  await page.locator(".gear").click();
  await page.getByRole("checkbox").uncheck();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("log")).toContainText("Answer 1");
  await send(page, "another");
  await expect(page.getByRole("log")).toContainText("Answer 2");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "private",
  );
  await open(page);
  await expect(page.getByRole("log")).toBeEmpty();
  await expect(page.getByText("Session only")).toBeVisible();
});
test("cloud enabled prevents sending", async ({ page }) => {
  const calls = await mock(page, false);
  await open(page);
  await send(page, "private");
  await expect(page.getByRole("alert")).toContainText("Local-only");
  expect(calls).toHaveLength(0);
});
if (process.env.LIGHTFLOW_TEST_MODEL) {
  test("local chat smoke test", async ({ page }) => {
    test.setTimeout(100000);
    await open(page);
    await send(page, "Reply with just the word OK.");
    await expect(page.locator(".assistant .reply")).toContainText("OK", {
      timeout: 90000,
    });
  });
}
test("deletion cancels pending replies and leaves an empty conversation", async ({
  page,
}) => {
  await mock(page);
  let finish;
  const wait = new Promise((resolve) => {
    finish = resolve;
  });
  await page.route("**/api/chat", async (route) => {
    await wait;
    await route.fulfill({
      json: { message: { role: "assistant", content: "Late reply" } },
    });
  });
  await open(page);
  const sent = page.waitForRequest("**/api/chat");
  await send(page, "Delete me");
  await sent;
  page.once("dialog", (d) => d.accept());
  await page.getByLabel("Delete chat").click();
  finish();
  await expect(page.getByRole("log")).toBeEmpty();
  await open(page);
  await expect(page.getByRole("log")).toBeEmpty();
});
test("temporary chats are not saved when persistence returns", async ({
  page,
}) => {
  await mock(page);
  await open(page);
  page.on("dialog", (d) => d.accept());
  for (const enabled of [false, true]) {
    await page.locator(".gear").click();
    await page.getByRole("checkbox").setChecked(enabled);
    await page.keyboard.press("Escape");
    if (!enabled) {
      await send(page, "private");
      await expect(page.getByRole("log")).toContainText("Answer 1");
    }
  }
  await page.getByText("New chat", { exact: true }).click();
  await send(page, "public");
  await expect(page.getByRole("log")).toContainText("Answer 2");
  await open(page);
  await expect(page.getByRole("log")).toContainText("public");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "private",
  );
});
if (process.env.LIGHTFLOW_TEST_MODEL) {
  test("Qwen generates a project with tasks from a chat reply", async ({
    page,
  }) => {
    test.setTimeout(180000);
    await open(page);
    await send(
      page,
      "Write a concise plan for a website launch. Include two tasks: test the site and publish it. No dates.",
    );
    await expect(
      page.getByRole("button", { name: "Add to board" }),
    ).toBeVisible({
      timeout: 90000,
    });
    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            JSON.parse(
              localStorage.getItem("lf.chat:Personal board"),
            ).threads[0].title.split(" ").length,
        ),
      )
      .toBeGreaterThanOrEqual(3);
    await page.getByRole("button", { name: "Add to board" }).click();
    await page.getByText("Generate proposal").click();
    await expect(
      page.locator(".transfer button.primary:enabled,.transfer [role=alert]"),
    ).toHaveText("Review draft", { timeout: 75000 });
    await page.getByText("Review draft").click();
    await expect(page.getByLabel("Project title")).not.toHaveValue("");
    await expect(page.getByLabel("Task title").first()).not.toHaveValue("");
    await page.getByText("Create project").click();
    await expect(page.locator("article")).toHaveCount(9);
  });
}
test("Markdown, safe math and a short saved title", async ({ page }) => {
  await mock(page);
  await page.route("**/api/chat", (route) =>
    route.fulfill({
      json: {
        message: {
          role: "assistant",
          content:
            route.request().postDataJSON().options.num_predict === 32
              ? "Plan the workshop"
              : [
                  "## Workshop",
                  "",
                  "**Schedule** and $x^2$",
                  "",
                  "\\[\\frac{1}{2}\\]",
                  "",
                  "|A|B|",
                  "|---|---|",
                  "|1|2|",
                  "",
                  "```js",
                  "const cost = '$x$'",
                  "```",
                  "",
                  "![image](https://example.invalid/img.png)",
                  "<img src=x>",
                  "[bad](javascript:alert(1))",
                ].join("\n"),
        },
      },
    }),
  );
  await open(page);
  await send(page, "Can you create a plan for a workshop?");
  const rich = page.locator(".reply .markdown");
  await expect(rich.locator("h2")).toHaveText("Workshop");
  await expect(rich.locator("strong")).toHaveText("Schedule");
  await expect(rich.locator(".katex")).toHaveCount(2);
  await expect(rich.locator(".katex-display")).toHaveCount(1);
  await expect(rich.locator("table td")).toHaveCount(2);
  await expect(rich.locator("pre code")).toContainText("$x$");
  await expect(rich.locator("img,script,a")).toHaveCount(0);
  await expect(page.locator(".chatPicker option")).toHaveText(
    "Plan the workshop",
  );
  await open(page);
  await expect(page.locator(".chatPicker option")).toHaveText(
    "Plan the workshop",
  );
});
test("append selected tasks without replacing the project or sharing it", async ({
  page,
}) => {
  await mock(page);
  const item = {
    title: "Book ideas",
    description: "Ideas",
    priority: "Low",
    due: "",
    status: "To Do",
  };
  const proposal = {
    ...item,
    tasks: [
      { ...item, title: "Visit library" },
      { ...item, title: "Buy books" },
    ],
  };
  await page.route("**/api/chat", (route) => {
    const body = route.request().postDataJSON();
    if (!body.format) return route.fallback();
    expect(JSON.stringify(body)).not.toContain("Reading list");
    return route.fulfill({
      json: {
        message: { role: "assistant", content: JSON.stringify(proposal) },
      },
    });
  });
  await open(page);
  await send(page, "Plan");
  await page.getByRole("button", { name: "Add to board" }).click();
  await page
    .locator(".transfer select")
    .selectOption({ label: "Reading list · To Do" });
  await page.getByText("Generate proposal").click();
  await expect(
    page.getByRole("checkbox", { name: "Visit library" }),
  ).not.toBeChecked();
  await page.getByText("Review draft").click();
  await expect(page.getByLabel("Project title")).toHaveValue("Reading list");
  await expect(page.getByLabel("Task title")).toHaveCount(3);
  await page.getByLabel("Task title").last().fill("Order books");
  await page.getByText("Save changes").click();
  await page.getByLabel("Tasks for Reading list").click();
  await expect(page.locator(".quick")).toContainText("Order books");
});
test("invalid proposal is rejected and cancellation does not write", async ({
  page,
}) => {
  await mock(page);
  await open(page);
  await send(page, "Plan");
  await page.getByRole("button", { name: "Add to board" }).click();
  const before = await page.evaluate(() => localStorage.getItem("board"));
  const item = {
    title: "Invalid",
    description: "",
    due: "",
    priority: "Low",
    status: "To Do",
  };
  await page.route("**/api/chat", (route) =>
    route.fulfill({
      json: {
        message: {
          role: "assistant",
          content: JSON.stringify({
            ...item,
            tasks: [{ ...item, status: "Done" }],
          }),
        },
      },
    }),
  );
  await page.getByText("Generate proposal").click();
  await expect(page.locator(".transfer [role=alert]")).toBeVisible();
  await page.locator(".transfer").getByText("Cancel").click();
  expect(await page.evaluate(() => localStorage.getItem("board"))).toEqual(
    before,
  );
});
test("wide Markdown tables preserve headers, identifiers and board width", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("theme", "Dark"));
  await mock(page);
  await page.route("**/api/chat", (route) =>
    route.fulfill({
      json: {
        message: {
          role: "assistant",
          content: [
            "| ID | Aufgabe | Beschreibung | Verantwortlich | Status |",
            "|---|---|---|---|---|",
            "| `P2-01` | Agenten-Framework wählen | Entscheidung für LangChain, LlamaIndex oder AutoGen. | Dev Lead | ⬜ To Do |",
            "| `P2-02` | Vektor-Datenbank einrichten | Einrichtung der Infrastruktur mit Embedding-Modellen (z.B. `all-MiniLM-L6-v2`). | Infra | ⬜ To Do |",
          ].join("\n"),
        },
      },
    }),
  );
  await open(page);
  await send(page, "Tabelle");
  const chat = page.getByRole("log");
  const table = chat.locator(".tableScroll");
  await expect(table).toBeVisible();
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await table.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
      true,
    );
    expect(await chat.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    expect(
      await table.locator("th,td code").evaluateAll((nodes) =>
        nodes.every((el) => {
          const r = document.createRange();
          r.selectNodeContents(el);
          return r.getClientRects().length === 1;
        }),
      ),
    ).toBe(true);
    await table.evaluate((el) => (el.scrollLeft = el.scrollWidth));
    expect(await table.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    await table.evaluate((el) => (el.scrollLeft = 0));
    await page.getByText("Expand table").click();
    const dialog = page.getByRole("dialog", { name: "Table", exact: true });
    await expect(dialog).toBeVisible();
    expect(
      await dialog.evaluate(
        (el) => el.getBoundingClientRect().width <= window.innerWidth,
      ),
    ).toBe(true);
    if (width === 1280)
      expect(
        await dialog
          .locator(".tableScroll")
          .evaluate((el) => el.clientWidth === el.scrollWidth),
      ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  }
});
test("AI edits are selective and remain a draft until saved", async ({
  page,
}) => {
  await mock(page);
  const changes = [
    { target: "project", field: "priority", value: "High" },
    { target: "project", field: "due", value: "2099-12-24" },
    { target: "project", field: "title", value: "Changed name" },
    { target: "task-2", field: "title", value: "Renew books" },
  ];
  const proposal = {
    changes,
    newTasks: [
      {
        title: "Buy gifts",
        description: "Gift cards",
        priority: "Low",
        status: "Backlog",
        due: "",
      },
    ],
  };
  let sent;
  await page.route("**/api/chat", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({
      json: {
        message: { role: "assistant", content: JSON.stringify(proposal) },
      },
    });
  });
  await open(page);
  await page.getByLabel("Actions for Reading list").click();
  await page.getByRole("button", { name: "Edit with AI", exact: true }).click();
  const dialog = page.locator(".revision");
  await dialog.locator("textarea").fill("Prioritize and revise");
  await dialog.getByText("Generate proposal").click();
  await expect(dialog.locator("ins")).toHaveCount(4);
  expect(JSON.stringify(sent)).not.toContain("Portfolio redesign");
  expect(JSON.stringify(sent)).toContain("Visit library");
  await dialog.getByRole("checkbox", { name: /Changed name/ }).uncheck();
  await dialog.getByText("Apply", { exact: true }).click();
  await expect(page.getByLabel("Project title")).toHaveValue("Reading list");
  await expect(page.getByLabel("Task title").nth(1)).toHaveValue("Renew books");
  await expect(page.getByLabel("Task title").last()).toHaveValue("Buy gifts");
  await expect(page.getByLabel("Due date").first()).toHaveValue("24/12/2099");
  expect(await page.evaluate(() => localStorage.getItem("board"))).toBeNull();
  await page.getByText("Save changes").click();
  await expect(
    page.locator("article").filter({ hasText: "Reading list" }),
  ).toContainText("High");
  await open(page);
  await page.getByText("Reading list", { exact: true }).click();
  await expect(page.getByLabel("Task title")).toHaveCount(3);
  await page.locator(".revise").click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".revision")).toHaveCount(0);
  await expect(page.getByLabel("Project title")).toBeVisible();
});
if (process.env.LIGHTFLOW_TEST_MODEL) {
  test("Qwen revises an existing project", async ({ page }) => {
    test.setTimeout(120000);
    await open(page);
    await page.getByText("Reading list", { exact: true }).click();
    await page.locator(".revise").click();
    const dialog = page.locator(".revision");
    await dialog
      .locator("textarea")
      .fill(
        "Set the project priority to High and add exactly one new task named Buy books. Leave all other fields unchanged.",
      );
    await dialog.getByText("Generate proposal").click();
    await expect(
      dialog.locator("button.primary:enabled,[role=alert]"),
    ).toHaveText("Apply", { timeout: 96000 });
    await dialog.getByText("Apply", { exact: true }).click();
    await expect(page.getByLabel("Priority").first()).toHaveValue("High");
    await expect(page.getByLabel("Task title")).toHaveCount(3);
    await page.getByText("Save changes").click();
    await expect(
      page.locator("article").filter({ hasText: "Reading list" }),
    ).toContainText("0/3");
  });
}
test("Turkish assistant labels and model language", async ({ page }) => {
  const calls = await mock(page);
  await open(page);
  await page.locator(".gear").click();
  await page.locator(".language").selectOption({ label: "Türkçe" });
  await page.keyboard.press("Escape");
  await expect(page.getByText("Yeni sohbet", { exact: true })).toBeVisible();
  await page
    .getByLabel("Mesaj", { exact: true })
    .fill("Bir proje planı hazırla");
  await page.getByRole("button", { name: "Gönder" }).click();
  await expect(page.getByRole("button", { name: "Panoya ekle" })).toBeVisible();
  expect(calls[0][0].content).toContain("Türkçe");
});
test("AI planning requires a date choice, covers both tasks and persists only on save", async ({
  page,
}) => {
  await mock(page);
  await page.route("**/api/chat", (route) =>
    route.fulfill({
      json: {
        message: {
          role: "assistant",
          content: JSON.stringify({
            estimates: [
              { id: 1, hours: 8, after: [] },
              { id: 2, hours: 8, after: [1] },
            ],
          }),
        },
      },
    }),
  );
  await open(page);
  await page.locator(".gear").click();
  const settings = page.locator(".settings");
  await settings.getByLabel("Hours per day").selectOption("4");
  await settings.getByRole("button", { name: "Sunday" }).click();
  await page.keyboard.press("Escape");
  await open(page);
  await page.locator(".gear").click();
  await expect(settings.getByLabel("Hours per day")).toHaveValue("4");
  await expect(
    settings.getByRole("button", { name: "Sunday" }),
  ).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Escape");
  await page.getByLabel("Actions for Reading list").click();
  await page.getByRole("button", { name: "Edit with AI", exact: true }).click();
  const dialog = page.locator(".revision");
  await dialog.locator("textarea").fill("Mach eine realistische Zeitplanung");
  const generate = dialog.getByText("Generate proposal");
  await expect(generate).toBeDisabled();
  await dialog.getByLabel("Existing dates").selectOption("reset");
  await generate.click();
  await expect(dialog.locator("ins")).toHaveCount(3);
  await dialog.getByText("Apply", { exact: true }).click();
  await expect(page.getByLabel("Start date")).toHaveCount(3);
  expect(await page.evaluate(() => localStorage.getItem("board"))).toBeNull();
  await page.getByText("Save changes").click();
  await open(page);
  await page.getByText("Reading list", { exact: true }).click();
  for (const input of await page.getByLabel("Due date", { exact: true }).all())
    await expect(input).not.toHaveValue("");
  await expect(page.getByLabel("Start date").last()).not.toHaveValue("");
});
test("rename preserves board chats while duplicate starts without history", async ({
  page,
}) => {
  await mock(page);
  await open(page);
  await send(page, "Keep this thread");
  await expect(page.getByRole("log")).toContainText("Answer 1");
  await page.getByText("Boards", { exact: true }).click();
  await page.getByLabel("Board options · Personal board").click();
  await page.getByText("Edit board", { exact: true }).click();
  await page.getByLabel("Board name").fill("Studio");
  await page.getByRole("dialog").getByText("Save", { exact: true }).click();
  await page.reload();
  await expect(page.getByText("Personal board", { exact: true })).toHaveCount(
    0,
  );
  await page.getByText("Studio", { exact: true }).click();
  await page.getByRole("button", { name: "Assistant" }).click();
  await expect(page.getByRole("log")).toContainText("Keep this thread");
  await page.getByText("Boards", { exact: true }).click();
  await page.getByLabel("Board options · Studio").click();
  await page.getByText("Duplicate", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Studio (2)" })).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("lf.chat:Studio (2)")),
  ).toBeNull();
});

test("OpenAI requires per-request approval and keeps credentials in memory", async ({
  page,
}) => {
  const calls = [];
  await page.route("https://api.openai.com/**", async (route) => {
    const req = route.request();
    calls.push(req);
    if (req.url().endsWith("/models"))
      return route.fulfill({
        json: { data: [{ id: "gpt-4.1-mini" }, { id: "gpt-image-1" }] },
      });
    return route.fulfill({
      json: {
        choices: [
          { finish_reason: "stop", message: { content: "Cloud answer" } },
        ],
      },
    });
  });
  await open(page);
  await page
    .locator(".assistant")
    .getByLabel("AI provider")
    .selectOption("OpenAI");
  await expect(page.locator(".settings .apiKey")).toBeFocused();
  await page.getByLabel("API key").fill("fake-secret");
  expect(calls).toHaveLength(0);
  await page.getByText("Test connection").click();
  const models = page.getByRole("combobox", { name: "Model", exact: true });
  await expect(models.locator("option")).toHaveCount(2);
  await models.selectOption("gpt-4.1-mini");
  await page.keyboard.press("Escape");
  await send(page, "Review me");
  const review = page.getByRole("dialog", { name: "Review cloud request" });
  await expect(review).toContainText("Review me");
  await expect(review).not.toContainText("fake-secret");
  await review.getByText("Cancel").click();
  await expect(review).toHaveCount(0);
  expect(calls).toHaveLength(1);
  await send(page, "Only this");
  await review.getByText("Send to OpenAI").click();
  await expect(page.getByRole("log")).toContainText("Cloud answer");
  expect(calls).toHaveLength(2);
  expect(calls[1].headers().authorization).toBe("Bearer fake-secret");
  expect(calls[1].postDataJSON()).toMatchObject({
    model: "gpt-4.1-mini",
    store: false,
    max_completion_tokens: 768,
  });
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
  ).not.toContain("fake-secret");
  await page.reload();
  await page.locator(".gear").click();
  await expect(page.locator(".settings").getByLabel("AI provider")).toHaveValue(
    "Ollama",
  );
});

test("desktop agents review task updates and chat without a workspace", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.calls = [];
    window.lightflowAgent = {
      cancel() {},
      async run(agent, prompt, files) {
        window.calls.push({ agent, prompt, files });
        return {
          text:
            agent === "codex"
              ? "Chat reply"
              : JSON.stringify({
                  summary: "Checked",
                  changes: [
                    {
                      target: "task-1",
                      field: "title",
                      value: "Reviewed task",
                    },
                  ],
                  newTasks: [],
                }),
        };
      },
    };
  });
  await open(page);
  await page
    .locator(".assistant")
    .getByLabel("AI provider")
    .selectOption("codex");
  await page.emulateMedia({ colorScheme: "dark" });
  await send(page, "hello");
  const modal = page.locator(".cloudReview");
  await expect(modal.locator(".reviewMessage")).toHaveText("hello");
  await expect(modal.locator("pre")).toBeHidden();
  expect(
    await modal.evaluate((el) => getComputedStyle(el).backgroundColor),
  ).not.toBe("rgba(0, 0, 0, 0)");
  await modal.locator("summary").click();
  await expect(modal.locator("pre")).toContainText("Use only this text");
  await page.getByText("Run agent", { exact: true }).click();
  await expect(page.getByRole("log")).toContainText("Chat reply");
  await page.getByLabel("Actions for Reading list").click();
  await page.getByRole("button", { name: "Edit with AI", exact: true }).click();
  const dialog = page.locator(".revision");
  await dialog.getByLabel("AI provider").selectOption("claude");
  await dialog
    .getByRole("combobox", { name: "Task", exact: true })
    .selectOption("0");
  await dialog.getByLabel("Instruction").fill("check");
  await dialog.getByText("Run agent").click();
  await expect(dialog.locator("pre")).toContainText("Checked");
  const calls = await page.evaluate(() => window.calls);
  expect(calls.map((c) => [c.agent, c.files])).toEqual([
    ["codex", false],
    ["claude", false],
  ]);
  expect(calls[1].prompt).not.toContain("Reading list");
  await dialog.getByText("Apply", { exact: true }).click();
  await expect(page.getByLabel("Task title").first()).toHaveValue(
    "Reviewed task",
  );
});
