import "dotenv/config"; // must be first: compose() reads DATABASE_PATH and DMX_DEFAULT_PORT from process.env
import { app, shell, BrowserWindow } from "electron";
import { join } from "path";
import { rmSync } from "fs";
import { electronApp, optimizer, is } from "@electron-toolkit/utils";
import icon from "../../resources/icon.png?asset";
import { wait } from "./utils/time";
import compose, { App } from "./composition-root";

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1920,
    height: 1080,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === "linux" ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      sandbox: false,
    },
  });

  mainWindow.on("ready-to-show", () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: "deny" };
  });

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env["ELECTRON_RENDERER_URL"]) {
    mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"]);
  } else {
    mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.

// Undefined until compose() succeeds: before-quit can fire during a failed startup.
let mainApp: App | undefined;
app.commandLine.appendSwitch("hide-scrollbars", "true");

app
  .whenReady()
  .then(async () => {
    // An installed app has no .env, and its own folder is read-only: the database goes with the user's data.
    const databasePath = (process.env["DATABASE_PATH"] ??= join(
      app.getPath("userData"),
      "database.sqlite",
    ));
    // RESET_DATABASE decides; unset, it is on in dev only. is.dev: a NODE_ENV left in the user's shell
    // must not wipe the database of an installed app. compose() seeds the new database.
    const resetDatabase =
      process.env["RESET_DATABASE"] ??
      String(is.dev && process.env["NODE_ENV"] === "development");
    if (resetDatabase === "true") rmSync(databasePath, { force: true });
    mainApp = compose();
    mainApp.controlLights.prepareAll(); // before start: the first frame sent is already right
    // No lyre plugged in must not prevent configuring lights and positions.
    await mainApp.connectDmx
      .connectToCurrentPort()
      .catch((e) => console.error("DMX start failed:", e));
    await mainApp.stateMachine.startStateMachine();
  })
  .then(() => {
    // Set app user model id for windows
    electronApp.setAppUserModelId("com.dreamlight.app");

    // Default open or close DevTools by F12 in development
    // and ignore CommandOrControl + R in production.
    // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
    app.on("browser-window-created", (_, window) => {
      optimizer.watchWindowShortcuts(window);
    });

    createWindow();

    app.on("activate", function () {
      // On macOS it"s common to re-create a window in the app when the
      // dock icon is clicked and there are no other windows open.
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  })
  .catch((e) => {
    console.error("Startup failed:", e);
    app.quit();
  });

// Quit when all windows are closed, except on macOS. There, it"s common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
let quitting = false;
app.on("before-quit", async (e) => {
  if (quitting) return;
  e.preventDefault();
  quitting = true;
  // finally : preventDefault() a bloqué la fermeture, une erreur ici (ex. port série débranché) laisserait l'app ouverte.
  try {
    if (mainApp) {
      mainApp.stateMachine.currentState?.onExit();
      mainApp.controlLights.turnOffAll();
      await wait(100);
      await mainApp.dmx.stop();
    }
  } catch (err) {
    console.error("Shutdown cleanup failed:", err);
  } finally {
    app.quit();
  }
});
