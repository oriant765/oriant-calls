const { app, BrowserWindow, Tray, Menu, nativeImage, session, shell } = require("electron");

const APP_URL = "https://oriant-calls.vercel.app/";
let mainWindow;
let tray;
let isQuitting = false;

app.setAppUserModelId("com.oriant.calls");

function createTrayIcon() {
  // A tiny self-contained monochrome icon keeps the tray functional without external assets.
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><rect x="2" y="2" width="28" height="28" rx="9" fill="#6d5dfc"/><path d="M10 11h12v8a3 3 0 0 1-3 3h-2l-3 3v-3h-1a3 3 0 0 1-3-3z" fill="white"/></svg>';
  return nativeImage.createFromDataURL("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg));
}

function showWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 620,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: "#111116",
    title: "Oriant Calls",
    icon: createTrayIcon(),
    webPreferences: {
      // Persist cookies, localStorage and IndexedDB between app launches.
      // This keeps the user signed in after closing and reopening the desktop app.
      partition: "persist:oriant-calls",
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.once("ready-to-show", showWindow);
  mainWindow.loadURL(APP_URL);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") && !url.startsWith(new URL(APP_URL).origin)) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    const target = new URL(url);
    const trusted = new URL(APP_URL);
    if (target.origin !== trusted.origin) {
      event.preventDefault();
      if (target.protocol === "https:") shell.openExternal(url);
    }
  });

  mainWindow.on("close", (event) => {
    if (!isQuitting && process.platform === "win32") {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function installPermissions() {
  const allowed = new Set(["media", "notifications", "display-capture", "fullscreen", "clipboard-read"]);
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    let origin = "";
    try {
      origin = new URL(details.requestingUrl || webContents.getURL()).origin;
    } catch {}
    callback(origin === new URL(APP_URL).origin && allowed.has(permission));
  });
  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    return requestingOrigin === new URL(APP_URL).origin && allowed.has(permission);
  });
}

app.whenReady().then(async () => {
  // The desktop client always loads the live web release. Clear Chromium cache
  // before each app launch so a fresh start picks up the latest deployed UI/assets.
  await session.defaultSession.clearCache();
  installPermissions();
  createWindow();

  tray = new Tray(createTrayIcon());
  tray.setToolTip("Oriant Calls");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Открыть Oriant Calls", click: showWindow },
    { type: "separator" },
    { label: "Выход", click: () => { isQuitting = true; app.quit(); } }
  ]));
  tray.on("double-click", showWindow);

  app.on("activate", showWindow);
});

app.on("before-quit", () => { isQuitting = true; });
app.on("window-all-closed", () => {
  if (process.platform !== "win32") app.quit();
});
