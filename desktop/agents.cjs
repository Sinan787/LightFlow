const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");

function executable(
  agent,
  {
    home = os.homedir(),
    platform = process.platform,
    arch = process.arch,
    dirs = [
      path.join(home, ".local", "bin"),
      "/opt/homebrew/bin",
      "/usr/local/bin",
      ...(process.env.PATH || "").split(path.delimiter),
    ],
    applications = "/Applications",
  } = {},
) {
  if (!["codex", "claude"].includes(agent)) return;
  const name = agent + (platform === "win32" ? ".exe" : "");
  const files = dirs
    .filter((d) => path.isAbsolute(d))
    .map((d) => path.join(d, name));
  if (agent === "codex" && platform === "darwin")
    files.push(
      path.join(applications, "Codex.app", "Contents", "Resources", name),
    );
  const root = path.join(home, ".vscode", "extensions");
  const prefix =
    agent === "codex" ? "openai.chatgpt-" : "anthropic.claude-code-";
  const cpu = arch === "arm64" ? "aarch64" : "x86_64";
  const target =
    platform === "darwin"
      ? "macos"
      : platform === "win32"
        ? "windows"
        : platform;
  try {
    const extensions = fs
      .readdirSync(root)
      .filter(
        (ext) =>
          ext.startsWith(prefix) &&
          /^\d+[\w.-]*$/.test(ext.slice(prefix.length)),
      )
      .sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
    for (const ext of extensions) {
      const base = path.join(root, ext);
      if (agent === "claude")
        files.push(path.join(base, "resources", "native-binary", name));
      else
        for (const osName of new Set([target, platform]))
          files.push(path.join(base, "bin", osName + "-" + cpu, name));
    }
  } catch (error) {
    if (error.code !== "ENOENT")
      console.warn("Cannot scan VS Code extensions", error.code);
  }
  return files.find((file) => {
    try {
      fs.accessSync(file, fs.constants.X_OK);
      return fs.statSync(file).isFile();
    } catch {
      return false;
    }
  });
}

function args(agent, files) {
  if (agent === "codex")
    return [
      "exec",
      "--ephemeral",
      "--disable",
      "plugins",
      ...(files
        ? []
        : ["--disable", "shell_tool", "--disable", "unified_exec"]),
      "--ignore-user-config",
      "--no-read-memories",
      "--no-subagents",
      "--web-search",
      "disabled",
      "--skip-git-repo-check",
      "--sandbox",
      files ? "workspace-write" : "read-only",
      "-",
    ];
  return [
    "-p",
    "--safe-mode",
    "--no-session-persistence",
    "--output-format",
    "text",
    "--tools",
    files ? "Read,Glob,Grep,Edit,Write" : "",
    "--permission-mode",
    files ? "acceptEdits" : "dontAsk",
  ];
}

function execute(binary, argv, cwd, prompt, signal) {
  return new Promise((resolve) => {
    const child = spawn(binary, argv, {
      cwd,
      env: {
        // Do not forward unrelated API keys or deployment credentials to a job.
        ...Object.fromEntries(
          Object.entries(process.env).filter(([key]) =>
            /^(HOME|USER|LOGNAME|SHELL|LANG|LC_\w+|TMPDIR|TEMP|TMP|SystemRoot|USERPROFILE|APPDATA|LOCALAPPDATA|PATHEXT|COMSPEC|XDG_CONFIG_HOME|CODEX_HOME)$/i.test(
              key,
            ),
          ),
        ),
        PATH: [
          path.dirname(binary),
          process.env.PATH,
          "/opt/homebrew/bin",
          "/usr/local/bin",
        ]
          .filter(Boolean)
          .join(path.delimiter),
      },
      windowsHide: true,
      detached: process.platform !== "win32",
      stdio: ["pipe", "pipe", "ignore"],
    });
    let output = "",
      failed = false;
    function stop() {
      failed = true;
      if (!child.pid) return;
      try {
        if (process.platform === "win32") child.kill();
        else process.kill(-child.pid, "SIGKILL");
      } catch {}
    }
    const timer = setTimeout(stop, 600000);
    signal.addEventListener("abort", stop, { once: true });
    child.on("error", () => {
      failed = true;
    });
    child.stdin.on("error", () => {
      failed = true;
    });
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      if (failed) return;
      output += chunk;
      if (output.length > 65536) stop();
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
      resolve(
        !failed && code === 0 && output.trim()
          ? { text: output.trim() }
          : { error: "failed" },
      );
    });
    child.stdin.end(prompt);
  });
}

function install({ ipcMain, dialog, app }, getWindow) {
  let job;
  const trusted = (e) =>
    e.sender === getWindow()?.webContents &&
    e.senderFrame === e.sender.mainFrame &&
    e.senderFrame?.url === "app://lightflow/index.html";
  ipcMain.on("agent:cancel", (e) => {
    if (trusted(e)) job?.abort();
  });
  app.on("before-quit", () => job?.abort());
  ipcMain.handle("agent:run", async (e, agent, prompt, files) => {
    if (
      !trusted(e) ||
      job ||
      typeof prompt !== "string" ||
      prompt.length > 24000 ||
      typeof files !== "boolean"
    )
      return { error: "failed" };
    const binary = executable(agent);
    if (!binary) return { error: "missing" };
    const controller = (job = new AbortController());
    const cancel = () => controller.abort();
    const win = getWindow();
    win.once("closed", cancel);
    e.sender.once("render-process-gone", cancel);
    e.sender.once("did-start-navigation", cancel);
    let temp;
    try {
      let cwd;
      const de = app.getLocale().startsWith("de");
      if (files) {
        const selected = await dialog.showOpenDialog(win, {
          properties: ["openDirectory"],
        });
        if (selected.canceled || controller.signal.aborted)
          return { error: "cancel" };
        cwd = fs.realpathSync(selected.filePaths[0]);
        if (cwd === os.homedir() || cwd === path.parse(cwd).root)
          return { error: "failed" };
      } else
        cwd = temp = fs.mkdtempSync(path.join(os.tmpdir(), "lightflow-agent-"));
      const approval = await dialog.showMessageBox(win, {
        type: "warning",
        buttons: de ? ["Abbrechen", "Starten"] : ["Cancel", "Run"],
        defaultId: 0,
        cancelId: 0,
        message: agent === "codex" ? "Codex" : "Claude Code",
        detail: [
          binary,
          files ? cwd : "",
          files
            ? de
              ? "Der Agent kann Dateien direkt ändern und Inhalte an den Anbieter senden. Codex darf Befehle ausführen. Nur vertrauenswürdige Ordner ohne Geheimnisse wählen. Abbrechen macht Änderungen nicht rückgängig."
              : "The agent can edit files directly and send contents to the provider. Codex can run commands. Choose a trusted folder without secrets. Cancellation does not undo edits."
            : de
              ? "Auftrag an den Anbieter senden? Kein Projektordner ausgewählt."
              : "Send this request to the provider? No project folder selected.",
          de ? "Es können Kosten entstehen." : "Charges may apply.",
        ]
          .filter(Boolean)
          .join("\n\n"),
      });
      if (controller.signal.aborted || approval.response !== 1)
        return { error: "cancel" };
      return await execute(
        binary,
        args(agent, files),
        cwd,
        prompt,
        controller.signal,
      );
    } catch {
      return { error: "failed" };
    } finally {
      win.removeListener("closed", cancel);
      if (!e.sender.isDestroyed()) {
        e.sender.removeListener("render-process-gone", cancel);
        e.sender.removeListener("did-start-navigation", cancel);
      }
      job = undefined;
      if (temp) fs.rm(temp, { recursive: true, force: true }, () => {});
    }
  });
}
module.exports = { install, executable, args, execute };
