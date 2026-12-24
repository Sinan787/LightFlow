const {
  app,
  BrowserWindow,
  Menu,
  net,
  protocol,
  session,
} = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

// Only expose files produced by Vite, never arbitrary paths on the device.
function serve(request) {
  const url = new URL(request.url);
  if (
    url.host !== "lightflow" ||
    request.method !== "GET" ||
    !/^\/(index\.html|logo\.svg|manifest\.webmanifest|assets\/[a-zA-Z0-9._-]+)$/.test(
      url.pathname,
    )
  )
    return new Response(null, { status: 404 });
  const file = path.join(app.getAppPath(), "dist", url.pathname);
  return net.fetch(pathToFileURL(file).href);
}

class Desktop {
  window = null;
  start() {
    require("./compatible.cjs")(() => this.window);
    require("./agents.cjs").install(require("electron"), () => this.window);
    protocol.handle("app", serve);
    const profile = session.defaultSession;
    profile.setPermissionRequestHandler((_contents, _permission, answer) =>
      answer(false),
    );
    profile.setPermissionCheckHandler(() => false);
    profile.webRequest.onHeadersReceived(
      { urls: ["app://lightflow/*"] },
      (details, done) =>
        done({
          responseHeaders: {
            ...details.responseHeaders,
            "Content-Security-Policy": [
              "default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' http://127.0.0.1:11434 https://api.openai.com/v1/; object-src 'none'; base-uri 'none'; frame-src 'none'",
            ],
          },
        }),
    );
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        ...(process.platform === "darwin" ? [{ role: "appMenu" }] : []),
        { role: "editMenu" },
        {
          label: "View",
          submenu: [
            { role: "resetZoom" },
            { role: "zoomIn" },
            { role: "zoomOut" },
            { role: "togglefullscreen" },
          ],
        },
        { role: "windowMenu" },
      ]),
    );
    this.open();
    app.on("activate", () => this.open());
  }
  open() {
    if (this.window) {
      if (this.window.isMinimized()) this.window.restore();
      this.window.focus();
      return;
    }
    const win = (this.window = new BrowserWindow({
      title: "LightFlow",
      width: 1320,
      height: 860,
      minWidth: 400,
      minHeight: 480,
      show: false,
      autoHideMenuBar: true,
      icon: path.join(__dirname, "icon.png"),
      webPreferences: {
        preload: path.join(__dirname, "preload.cjs"),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    }));
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    win.once("ready-to-show", () => win.show());
    win.on("closed", () => {
      this.window = null;
    });
    win.loadURL("app://lightflow/index.html");
  }
}
const desktop = new Desktop();
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (app.isReady()) desktop.open();
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
  app.whenReady().then(() => desktop.start());
}
