const { ipcMain } = require("electron");

module.exports = function install(getWindow) {
  const jobs = new Map();
  function trusted(e) {
    return (
      e.sender === getWindow()?.webContents &&
      e.senderFrame === e.sender.mainFrame &&
      e.senderFrame?.url === "app://lightflow/index.html"
    );
  }
  ipcMain.on("compatible:cancel", (e, id) => {
    if (trusted(e)) jobs.get(id)?.abort();
  });
  ipcMain.handle("compatible:request", async (e, id, base, key, body) => {
    if (
      !trusted(e) ||
      typeof id !== "string" ||
      jobs.has(id) ||
      jobs.size >= 4 ||
      typeof base !== "string" ||
      typeof key !== "string" ||
      key.length > 8192
    )
      return null;
    const controller = new AbortController();
    jobs.set(id, controller);
    const cancel = () => controller.abort();
    const win = getWindow();
    win.once("closed", cancel);
    e.sender.once("did-start-navigation", cancel);
    e.sender.once("render-process-gone", cancel);
    try {
      const url = new URL(base);
      if (
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        !(
          url.protocol === "https:" ||
          (url.protocol === "http:" &&
            ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
        )
      )
        return null;
      const chat = body !== undefined;
      if (
        chat &&
        (typeof body !== "string" ||
          body.length > 200000 ||
          !Array.isArray(JSON.parse(body).messages))
      )
        return null;
      url.pathname =
        url.pathname.replace(/\/+$/, "") +
        (chat ? "/chat/completions" : "/models");
      const response = await fetch(url, {
        method: chat ? "POST" : "GET",
        body,
        redirect: "error",
        credentials: "omit",
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(180000),
        ]),
        headers: {
          ...(key ? { Authorization: "Bearer " + key } : {}),
          ...(chat ? { "Content-Type": "application/json" } : {}),
        },
      });
      if (!response.ok || !response.body) {
        await response.body?.cancel();
        return null;
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > 1048576) return null;
        chunks.push(chunk);
      }
      return Buffer.concat(chunks).toString("utf8");
    } catch {
      return null;
    } finally {
      jobs.delete(id);
      win.removeListener("closed", cancel);
      if (!e.sender.isDestroyed()) {
        e.sender.removeListener("did-start-navigation", cancel);
        e.sender.removeListener("render-process-gone", cancel);
      }
    }
  });
};
