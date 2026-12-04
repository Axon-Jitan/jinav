// Isolated headless UI integration tests. No desktop driver, real apps, secrets or OS input.
// Uses production renderer, IPC handlers, validation and ConfigStore. OS/model boundaries are doubles.
import { chromium, expect } from "@playwright/test";
import { build } from "esbuild";
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, mkdtemp, stat } from "node:fs/promises";
import { resolve, join, extname, sep } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { release, arch, platform } from "node:os";

const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
const output = resolve("out/private-team/settings-ui");
await mkdir(output, { recursive: true });
const fixture = await mkdtemp(join(output, "profile-"));
const runtime = join(fixture, "runtime.cjs");
await build({
  stdin: {
    contents: `export {ConfigStore} from './src/main/configStore'; export {launcherIpc} from './src/main/launcherIpc'; export {defaultConfig} from './src/shared/config'; export {channels} from './src/shared/bridge'; export {appRanking} from './src/shared/appRanking'; export {strings} from './src/renderer/strings'; export {disabledTasksIpc} from './src/main/disabledTasksIpc'; export {launcherOnlyConfig} from './src/shared/launcherOnly';`,
    resolveDir: root,
  },
  bundle: true,
  platform: "node",
  format: "cjs",
  outfile: runtime,
  plugins: [
    {
      name: "inert-electron",
      setup(b) {
        b.onResolve({ filter: /^electron$/ }, () => ({
          path: "electron",
          namespace: "test-only",
        }));
        b.onLoad({ filter: /.*/, namespace: "test-only" }, () => ({
          contents: `export const app={getAppPath:()=>process.cwd(),setLoginItemSettings:value=>globalThis.__settingsNative.push(value)}; export const dialog={showOpenDialog:async()=>({canceled:false,filePaths:['C:\\\\Test Apps\\\\Manual.exe']})};`,
        }));
      },
    },
  ],
});
const {
  ConfigStore,
  launcherIpc,
  defaultConfig,
  channels,
  appRanking,
  strings: s,
  disabledTasksIpc,
  launcherOnlyConfig,
} = createRequire(import.meta.url)(runtime);
process.resourcesPath ??= fixture;
globalThis.__settingsNative = [];
const apps = [
  "Editor",
  "Browser",
  "Mail",
  "Calendar",
  "Notes",
  "Calculator",
  "Paint",
  "Files",
  "Services",
].map((name, i) => ({
  id: `test-${i}`,
  name,
  path: `C:\\Test Apps\\${name}.exe`,
}));
const target = {
  id: "test-window",
  app: "Editor.exe",
  title: "Disposable editor",
  pid: 123,
};
let store, handlers, calls, history, failNext, maximized, task;
let discoveryMode = "normal",
  discoveryWaiters = [],
  blockSave = false,
  releaseSave = () => {};
let failWindowCommand = "";
const windows = {
  isVisible: () => true,
  isFocused: () => true,
  hide() {},
  webContents: { send() {} },
};
const ranking = () =>
  appRanking(
    store.config,
    apps,
    history,
    apps.slice(0, 3).map((a) => a.id),
  );
const launcher = {
  window: windows,
  settings: {
    window: windows,
    control(command) {
      if (command === "maximize") maximized = !maximized;
      return { maximized };
    },
  },
  get wheelApps() {
    return ranking();
  },
  resolveApps: async () => ranking(),
  appearanceChanged() {},
  dismiss() {},
  show: async () => {},
  showSettings: async () => {},
  tryMenu: async () => {},
  viewReady() {},
  label() {},
};
async function reset(patch = {}) {
  store = new ConfigStore(fixture);
  await store.load();
  await store.save(
    launcherOnlyConfig({
      ...structuredClone(defaultConfig),
      guideSeen: true,
      model: "test-model",
      ...patch,
    }),
  );
  store.inputMonitoring = true;
  handlers = new Map();
  calls = [];
  failNext = "";
  failWindowCommand = "";
  maximized = false;
  discoveryMode = "normal";
  discoveryWaiters = [];
  blockSave = false;
  history = apps.slice(0, 7).map((a, i) => ({
    id: a.id,
    activated: Date.now() - i * 1000,
    launches: [Date.now() - i * 1000],
  }));
  task = { runId: "fixture-run", phase: "idle", step: 0, message: "" };
  globalThis.__settingsNative = [];
  launcherIpc(
    (channel, handler) => handlers.set(channel, handler),
    store,
    {
      entries: [...apps],
      discover: async () => [...apps],
      icon: async (a) => a,
      launch: async () => [],
    },
    { replace: (shortcut) => shortcut !== "Ctrl+Alt+X" },
    launcher,
    { executableSuffix: ".exe" },
  );
  disabledTasksIpc((channel, handler) => handlers.set(channel, handler));
}
await reset();
async function dispatch(method, args) {
  calls.push({ method, args });
  try {
    if (method === "settingsWindow" && args[0] === failWindowCommand) {
      failWindowCommand = "";
      throw Error("Simulated connection failure");
    }
    if (method === "discover") {
      if (discoveryMode === "error")
        throw Error("Simulated app discovery failure");
      if (
        discoveryMode === "hold" ||
        (discoveryMode === "refresh-hold" && args[0] === true)
      ) {
        await new Promise((resolve) => discoveryWaiters.push(resolve));
        return { ok: true, value: [...apps] };
      }
    }
    if (method === "saveConfig" && blockSave)
      await new Promise((resolve) => {
        releaseSave = resolve;
      });
    if (method === failNext) {
      failNext = "";
      throw Error("Simulated connection failure");
    }
    const handler = handlers.get(channels[method]);
    let value;
    if (handler) {
      const payload =
        method === "launch"
          ? { id: args[0], windowId: args[1] }
          : method === "tooltip"
            ? { id: args[0], page: args[1] }
            : args[0];
      value = await handler(payload);
    } else if (method === "bootstrap")
      value = {
        config: store.config,
        notice: "",
        credential: "unconfigured",
        platform: "Windows (simulated)",
        modelProvisioned: false,
        modelConnected: false,
        inputMonitoring: true,
        desktopReady: true,
      };
    else if (method === "taskState") value = task;
    else if (method === "windows") value = [target];
    else if (method === "driverStatus")
      value = "Simulated permission check: available";
    else if (method === "clearAppHistory") history = [];
    else if (method === "clearHistory") value = undefined;
    else if (method === "chooseVerificationFile")
      value = "C:\\Disposable\\checklist.txt";
    else if (method === "startTask")
      task = {
        ...task,
        phase: "running",
        step: 1,
        message: "Simulated task running",
      };
    else if (method === "stopTask")
      task = {
        ...task,
        phase: "cancelled",
        message: "Simulated task cancelled",
      };
    else if (method === "pauseTask")
      task = { ...task, phase: args[0] ? "paused" : "running" };
    else if (method === "approve")
      task = { ...task, phase: args[0] ? "running" : "cancelled" };
    else throw Error(`Unimplemented test boundary: ${method}`);
    return { ok: true, value };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (
      url.pathname === "/favicon.ico" ||
      url.pathname.endsWith("jinav-logo.svg")
    ) {
      res.setHeader("Content-Type", "image/svg+xml");
      res.end(await readFile("resources/jinav-logo.svg"));
      return;
    }
    const path = resolve(
      "dist/renderer",
      url.pathname === "/"
        ? "index.html"
        : `.${decodeURIComponent(url.pathname)}`,
    );
    if (!path.startsWith(resolve("dist/renderer") + sep)) {
      res.writeHead(403);
      res.end();
      return;
    }
    res.setHeader(
      "Content-Type",
      {
        ".html": "text/html",
        ".js": "text/javascript",
        ".css": "text/css",
        ".woff": "font/woff",
        ".woff2": "font/woff2",
        ".svg": "image/svg+xml",
      }[extname(path)] ?? "application/octet-stream",
    );
    res.end(await readFile(path));
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}/?view=settings`;
const candidates = [
  process.env.JINAV_TEST_BROWSER,
  chromium.executablePath(),
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);
let executablePath;
for (const path of candidates) {
  try {
    await stat(path);
    executablePath = path;
    break;
  } catch {}
}
if (!executablePath)
  throw Error(
    "No headless Chromium available. Set JINAV_TEST_BROWSER; no browser is downloaded automatically.",
  );
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ["--disable-background-networking"],
});
const browserVersion = browser.version();
const context = await browser.newContext({
  viewport: { width: 1040, height: 760 },
  reducedMotion: "reduce",
});
await context.route("**/*", (route) =>
  route.request().url().startsWith(base.split("?")[0])
    ? route.continue()
    : route.abort(),
);
context.setDefaultTimeout(7000);
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.exposeFunction("__fixtureBridge", dispatch);
await page.addInitScript(() => {
  const listeners = new Map();
  const emit = (event, ...args) => {
    for (const fn of listeners.get(event) ?? []) fn(...args);
  };
  const on = (event) => (fn) => {
    const set = listeners.get(event) ?? new Set();
    set.add(fn);
    listeners.set(event, set);
    return () => set.delete(fn);
  };
  window.__testEmit = emit;
  window.jinav = {};
  for (const event of [
    "Task",
    "View",
    "SettingsPage",
    "ShortcutRecorded",
    "WheelChanged",
    "AppearanceChanged",
    "Tooltip",
  ])
    window.jinav[`on${event}`] = on(event);
  for (const method of [
    "bootstrap",
    "taskState",
    "discover",
    "manualApp",
    "saveConfig",
    "settingsWindow",
    "shortcutCapture",
    "wheelApps",
    "settings",
    "hide",
    "prompt",
    "tryMenu",
    "driverStatus",
    "clearAppHistory",
    "clearHistory",
    "viewReady",
    "tooltip",
    "launch",
    "windows",
    "chooseVerificationFile",
    "startTask",
    "saveKey",
    "testModel",
    "stopTask",
    "pauseTask",
    "approve",
  ])
    window.jinav[method] = async (...args) => {
      const result = await window.__fixtureBridge(method, args);
      if (result.ok) {
        if (method === "saveConfig") emit("AppearanceChanged", args[0]);
        if (method === "prompt") emit("View", "prompt");
        if (method === "tryMenu") emit("View", "menu");
        if (method === "settings") {
          emit("View", "settings");
          emit("SettingsPage", args[0] ?? "menu");
        }
        if (method === "startTask") {
          emit("Task", {
            runId: "fixture-run",
            phase: "running",
            step: 1,
            message: "Simulated task running",
          });
          emit("View", "progress");
        }
        if (method === "stopTask")
          emit("Task", {
            runId: "fixture-run",
            phase: "cancelled",
            step: 1,
            message: "Simulated task cancelled",
          });
        if (method === "pauseTask")
          emit("Task", {
            runId: "fixture-run",
            phase: args[0] ? "paused" : "running",
            step: 1,
            message: "Simulated task",
          });
        if (method === "approve")
          emit("Task", {
            runId: "fixture-run",
            phase: args[0] ? "running" : "cancelled",
            step: 1,
            message: "Simulated approval",
          });
      }
      return result;
    };
});
const reports = [];
const button = (name) => page.getByRole("button", { name, exact: true });
const saved = async (key, value) => {
  await expect.poll(() => store.config[key]).toEqual(value);
  // Wait for the renderer's saved commit too, not only the earlier disk write.
  await expect(page.locator(".sidebar-status")).toContainText(s.saved);
};
const navigate = async (name) => {
  await page
    .locator(".settings-sidebar")
    .getByRole("button", { name, exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
};
const fresh = async (patch) => {
  await reset(patch);
  await page.goto(base);
  await expect(page.locator(".settings-layout")).toBeVisible();
};
async function scenario(name, run) {
  const started = Date.now();
  try {
    await run();
    reports.push({ name, result: "passed", durationMs: Date.now() - started });
    console.log(`PASS ${name}`);
  } catch (error) {
    reports.push({ name, result: "failed", error: error.message });
    console.error(`FAIL ${name}: ${error.message}`);
    await page
      .screenshot({ path: join(output, `failure-${reports.length}.png`) })
      .catch(() => {});
  }
}
try {
  await scenario(
    "First visit, welcome completion and real settings reload",
    async () => {
      await fresh({ guideSeen: false });
      await expect(
        page.getByText("Welcome to jinav", { exact: true }),
      ).toBeVisible();
      expect(
        calls.some((c) =>
          ["startTask", "driverStatus", "windows"].includes(c.method),
        ),
      ).toBe(false);
      await button("Got it, customise my menu").click();
      await saved("guideSeen", true);
      expect(
        JSON.parse(await readFile(join(fixture, "settings.json"), "utf8"))
          .guideSeen,
      ).toBe(true);
      store = new ConfigStore(fixture);
      await store.load();
      await page.reload();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(s.menu);
      await navigate(s.helpGuide);
      await expect(
        page.getByText("Your quick reference", { exact: true }),
      ).toBeVisible();
      await expect(button("Got it, customise my menu")).toHaveCount(0);
    },
  );
  await scenario(
    "Every guide topic, quick-start link and keyboard disclosure",
    async () => {
      await fresh();
      await navigate(s.helpGuide);
      for (const [label, title] of [
        ["Set your shortcut", s.general],
        ["Choose your apps", s.menu],
        ["Adjust your wheel", s.appearance],
      ]) {
        await button(label).click();
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
        await navigate(s.helpGuide);
      }
      const count = await page.locator(".guide-topics details").count();
      expect(count).toBe(5);
      for (let i = 0; i < count; i++) {
        const detail = page.locator(".guide-topics details").nth(i);
        await detail.locator("summary").focus();
        await page.keyboard.press("Enter");
        await expect(detail).toHaveAttribute("open", "");
        await detail.getByRole("button").click();
        await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(
          s.helpGuide,
        );
        await navigate(s.helpGuide);
      }
      await expect(page.locator(".setting-info")).toHaveCount(0);
    },
  );
  await scenario(
    "Page headings stay unmarked while keyboard controls retain focus rings",
    async () => {
      for (const theme of ["light", "dark"]) {
        await fresh({ theme });
        await navigate(s.helpGuide);
        const heading = page.getByRole("heading", { level: 1 });
        await expect(heading).toBeFocused();
        expect(
          await heading.evaluate((el) => getComputedStyle(el).outlineStyle),
        ).toBe("none");
        await heading.press("Tab");
        const next = button("Set your shortcut");
        await expect(next).toBeFocused();
        expect(
          await next.evaluate((el) => getComputedStyle(el).outlineStyle),
        ).toBe("solid");
        expect(
          await next.evaluate((el) =>
            parseFloat(getComputedStyle(el).outlineWidth),
          ),
        ).toBeGreaterThanOrEqual(2);
        await next.press("Enter");
        await expect(heading).toHaveText(s.general);
        await expect(heading).toBeFocused();
        expect(
          await heading.evaluate((el) => getComputedStyle(el).outlineStyle),
        ).toBe("none");
      }
    },
  );
  await scenario(
    "Activation modes, startup toggles and shortcut record/type/cancel/conflict",
    async () => {
      await fresh();
      await navigate(s.general);
      for (const mode of ["toggle", "open", "hold"]) {
        await page
          .getByLabel(s.activationStyle, { exact: true })
          .selectOption(mode);
        await saved("activationStyle", mode);
      }
      for (const [label, key] of [
        [s.launchSignIn, "launchOnLogin"],
        [s.startQuietly, "startQuietly"],
      ]) {
        const firstValue = !store.config[key];
        await page.getByLabel(label, { exact: true }).click();
        await saved(key, firstValue);
        await page.getByLabel(label, { exact: true }).click();
        await saved(key, !firstValue);
      }
      expect(globalThis.__settingsNative.length).toBe(2);
      await button(s.change).click();
      await button(s.shortcutType).click();
      await page
        .getByLabel(s.shortcutCapture, { exact: true })
        .fill("Ctrl+Alt+J");
      await button(s.confirm).click();
      await saved("shortcut", "Ctrl+Alt+J");
      await button(s.change).click();
      await page.evaluate(() =>
        window.__testEmit("ShortcutRecorded", "Ctrl+Alt+K"),
      );
      await button(s.cancel).click();
      expect(store.config.shortcut).toBe("Ctrl+Alt+J");
      await button(s.change).click();
      await button(s.shortcutType).click();
      await page
        .getByLabel(s.shortcutCapture, { exact: true })
        .fill("Ctrl+Alt+X");
      await button(s.confirm).click();
      await expect(page.locator("#shortcut-error")).toContainText(
        "Shortcut unavailable",
      );
      expect(store.config.shortcut).toBe("Ctrl+Alt+J");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    },
  );
  await scenario(
    "App picker search, clear, select-all, utilities, chips, browse, save and cancel",
    async () => {
      await fresh();
      await button(s.addApp).first().click();
      const dialog = page.getByRole("dialog");
      await page.getByLabel(s.search, { exact: true }).fill("Editor");
      await page.getByLabel("Editor", { exact: true }).check();
      await button(s.clearSearch).click();
      await button(s.selectShown).click();
      await button(s.deselectShown).click();
      await button(s.showSystemTools).click();
      await expect(page.getByLabel("Services", { exact: true })).toBeVisible();
      await button(s.hideSystemTools).click();
      await page.getByLabel("Mail", { exact: true }).check();
      await button("Remove Mail").click();
      await button(s.manualFile).click();
      await expect(button("Remove Manual")).toBeVisible();
      await button(s.cancel).click();
      expect(store.config.apps).toHaveLength(0);
      await button(s.addApp).first().click();
      await page.getByLabel("Editor", { exact: true }).check();
      await page.getByLabel("Browser", { exact: true }).check();
      await dialog.getByRole("button", { name: /Add to menu/ }).click();
      await saved("apps", apps.slice(0, 2));
      await button(s.addApp).click();
      await dialog.getByRole("button", { name: s.close, exact: true }).click();
      await button(s.addApp).click();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
    },
  );
  await scenario(
    "Close/search/chip controls stay outside native drag regions",
    async () => {
      await fresh({ apps: apps.slice(0, 2) });
      const region = (selector) =>
        page
          .locator(selector)
          .evaluate((el) =>
            getComputedStyle(el).getPropertyValue("-webkit-app-region"),
          );
      expect(await region(".settings-window-titlebar")).toBe("drag");
      expect(await region(".settings-title")).toBe("no-drag");
      expect(await region(".settings-sidebar")).toBe("no-drag");
      await button(s.addApp).click();
      const dialog = page.getByRole("dialog");
      expect(await region(".settings-window-titlebar")).toBe("no-drag");
      expect(await region(".picker-close")).toBe("no-drag");
      await page.getByLabel(s.search, { exact: true }).fill("Editor");
      await button(s.clearSearch).click();
      await expect(page.getByLabel(s.search, { exact: true })).toHaveValue("");
      await button("Remove Editor").click();
      await expect(button("Remove Editor")).toHaveCount(0);
      await dialog.locator(".picker-close").click();
      await expect(dialog).toHaveCount(0);
      await expect(button(s.addApp)).toBeFocused();
      expect(await region(".settings-window-titlebar")).toBe("drag");
      expect(store.config.apps).toHaveLength(2);
    },
  );
  await scenario(
    "Loading is dismissible and late discovery cannot close a new picker",
    async () => {
      await fresh();
      discoveryMode = "hold";
      await button(s.addApp).first().click();
      await expect(
        page.getByText(s.findingApps, { exact: true }),
      ).toBeVisible();
      await expect(page.locator(".picker-count")).toHaveCount(0);
      await page.screenshot({
        path: join(output, "picker-loading-headless.png"),
      });
      await page.getByRole("dialog").locator(".picker-close").click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      const oldRequests = [...discoveryWaiters];
      discoveryWaiters = [];
      discoveryMode = "normal";
      await button(s.addApp).first().click();
      await expect(page.getByLabel("Editor", { exact: true })).toBeVisible();
      for (const resolve of oldRequests) resolve();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    },
  );
  await scenario(
    "Cached apps stay usable during refresh and discovery failures recover",
    async () => {
      await fresh();
      discoveryMode = "refresh-hold";
      await button(s.addApp).first().click();
      await expect(page.getByLabel("Editor", { exact: true })).toBeVisible();
      await expect(button("Refresh apps")).toBeDisabled();
      await page.getByLabel("Editor", { exact: true }).check();
      await page.getByRole("dialog").locator(".picker-close").click();
      for (const resolve of discoveryWaiters) resolve();
      discoveryWaiters = [];
      discoveryMode = "error";
      await button(s.addApp).first().click();
      await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
        "Simulated app discovery failure",
      );
      discoveryMode = "normal";
      await button("Try again").click();
      await expect(page.getByLabel("Editor", { exact: true })).toBeVisible();
      await button("Refresh apps").click();
      await expect(page.getByLabel("Editor", { exact: true })).toBeVisible();
      await page.getByRole("dialog").locator(".picker-close").click();
    },
  );
  await scenario(
    "Save failure remains recoverable and close works while saving",
    async () => {
      await fresh();
      await button(s.addApp).first().click();
      await page.getByLabel("Editor", { exact: true }).check();
      failNext = "saveConfig";
      await page
        .getByRole("dialog")
        .getByRole("button", { name: /Add to menu/ })
        .click();
      await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
        "could not be saved",
      );
      await page.getByRole("dialog").locator(".picker-close").click();
      expect(store.config.apps).toHaveLength(0);
      await button(s.addApp).first().click();
      await page.getByLabel("Editor", { exact: true }).check();
      blockSave = true;
      try {
        await page
          .getByRole("dialog")
          .getByRole("button", { name: /Add to menu/ })
          .click();
        await expect(
          page.getByRole("dialog").getByText(/Saving your selection/),
        ).toBeVisible();
        await page.getByRole("dialog").locator(".picker-close").click();
        await expect(page.getByRole("dialog")).toHaveCount(0);
      } finally {
        blockSave = false;
        releaseSave();
      }
      await saved("apps", [apps[0]]);
      await button(s.addApp).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.getByRole("dialog").locator(".picker-close").click();
    },
  );
  await scenario(
    "Picker fits small windows and follows light/dark palettes",
    async () => {
      for (const theme of ["light", "dark"]) {
        await fresh({ theme, apps: apps.slice(0, 4) });
        await page.setViewportSize({ width: 620, height: 440 });
        await button(s.addApp).click();
        const dialog = page.getByRole("dialog");
        await expect(dialog.locator(".picker-close")).toBeVisible();
        await expect(
          dialog.getByRole("button", { name: s.cancel, exact: true }),
        ).toBeVisible();
        const fits = await dialog.evaluate((el) => {
          const box = el.getBoundingClientRect();
          return (
            box.top >= 0 &&
            box.left >= 0 &&
            box.right <= innerWidth &&
            box.bottom <= innerHeight &&
            el.scrollWidth <= el.clientWidth + 1
          );
        });
        expect(fits).toBe(true);
        await dialog.locator(".picker-close").click();
        await page.setViewportSize({ width: 1040, height: 760 });
      }
      await fresh({ apps: apps.slice(0, 4) });
      await button(s.addApp).click();
      await expect(
        page
          .getByRole("dialog")
          .getByRole("checkbox", { name: "Editor", exact: true }),
      ).toBeVisible();
      await page.screenshot({ path: join(output, "picker-headless.png") });
      await page.getByRole("dialog").locator(".picker-close").click();
    },
  );
  await scenario(
    "Window command failures are visible and controls can retry",
    async () => {
      await fresh();
      failWindowCommand = "maximize";
      await button(s.maximize).click();
      await expect(page.getByRole("alert")).toContainText(
        "Simulated connection failure",
      );
      await button(s.maximize).click();
      await expect(button(s.restoreWindow)).toBeVisible();
      await expect(page.getByRole("alert")).toHaveCount(0);
      await button(s.restoreWindow).click();
      await expect(button(s.maximize)).toBeVisible();
    },
  );
  await scenario(
    "App ordering, removal, source modes, pins, recent limits and history confirmation",
    async () => {
      await fresh({ apps: apps.slice(0, 3) });
      const row = (index) =>
        page.locator(".menu-controls > .selected-apps > li").nth(index);
      await row(1).locator("summary").click();
      await row(1).getByRole("button", { name: s.up, exact: true }).click();
      await saved("apps", [apps[1], apps[0], apps[2]]);
      await row(0).locator("summary").click();
      await row(0).getByRole("button", { name: s.down, exact: true }).click();
      await saved("apps", apps.slice(0, 3));
      await row(2).locator("summary").click();
      await row(2).getByRole("button", { name: s.remove, exact: true }).click();
      await saved("apps", apps.slice(0, 2));
      for (const mode of [
        "recent",
        "frequent",
        "running",
        "pinned-recent",
        "selected",
      ]) {
        await page.getByRole("combobox", { name: s.showOnWheel }).click();
        await page
          .getByRole("option", {
            name: new RegExp(`^${s.sourceNames[mode].replaceAll("+", "\\+")}`),
          })
          .click();
        await saved("appSource", mode);
      }
      await page.getByRole("combobox", { name: s.showOnWheel }).click();
      await page
        .getByRole("option", { name: /^Pinned \+ recently used/ })
        .click();
      await saved("appSource", "pinned-recent");
      await page
        .getByLabel(s.recentWheelSize, { exact: true })
        .selectOption("3");
      await saved("recentWheelSize", 3);
      await page
        .locator(".dynamic-apps")
        .getByRole("button", { name: s.pinApp, exact: true })
        .first()
        .click();
      await expect.poll(() => store.config.apps.length).toBe(3);
      await button(s.clearAppHistory).click();
      await button(s.cancel).click();
      expect(history.length).toBeGreaterThan(0);
      await button(s.clearAppHistory).click();
      await button(s.confirm).click();
      await expect.poll(() => history.length).toBe(0);
    },
  );
  await scenario(
    "Every appearance choice, angle/radius changes, reset and persisted theme",
    async () => {
      await fresh({ apps: apps.slice(0, 3) });
      await navigate(s.appearance);
      for (const [label, key, values] of [
        [s.iconSize, "iconSize", ["small", "medium", "large"]],
        [s.background, "menuBackground", ["soft", "solid", "none"]],
        [s.appNames, "appNames", ["hidden", "hover", "always"]],
      ]) {
        for (const value of values) {
          await page.getByLabel(label, { exact: true }).selectOption(value);
          await saved(key, value);
        }
      }
      for (const value of ["radial", "horizontal", "custom"]) {
        await page
          .getByLabel("Label direction", { exact: true })
          .selectOption(value);
        await saved("labelDirection", value);
      }
      await page.getByLabel("Maximum tilt", { exact: true }).focus();
      await page.keyboard.press("ArrowRight");
      await saved("labelAngle", 5);
      await button("Reset tilt").click();
      await saved("labelAngle", 0);
      await page.getByLabel(s.menuRadius, { exact: true }).focus();
      await page.keyboard.press("ArrowRight");
      await saved("menuRadius", defaultConfig.menuRadius + 2);
      await page.getByLabel(s.appNames, { exact: true }).selectOption("hover");
      await saved("appNames", "hover");
      for (const value of ["top", "bottom", "auto"]) {
        await page
          .getByLabel(s.labelPosition, { exact: true })
          .selectOption(value);
        await saved("labelPosition", value);
      }
      for (const value of ["dark", "system", "light"]) {
        await page.getByLabel(s.theme, { exact: true }).selectOption(value);
        await saved("theme", value);
      }
      await page
        .getByLabel(s.animation, { exact: true })
        .selectOption("reduced");
      await saved("reducedMotion", true);
      await expect(page.locator("html")).toHaveAttribute(
        "data-motion",
        "reduce",
      );
      await page
        .getByLabel(s.animation, { exact: true })
        .selectOption("system");
      await saved("reducedMotion", false);
      await page.reload();
      await navigate(s.appearance);
      await expect(page.getByLabel(s.menuRadius, { exact: true })).toHaveValue(
        String(defaultConfig.menuRadius + 2),
      );
    },
  );
  await scenario("Failure feedback, retained settings and retry", async () => {
    await fresh();
    await navigate(s.appearance);
    failNext = "saveConfig";
    await page.getByLabel(s.theme, { exact: true }).selectOption("dark");
    await expect(page.getByRole("alert")).toContainText(
      "Simulated connection failure",
    );
    expect(store.config.theme).toBe("light");
    await expect(page.locator(".sidebar-status")).toContainText(
      "Changes not saved",
    );
    await page.getByLabel(s.theme, { exact: true }).selectOption("dark");
    await saved("theme", "dark");
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
  await scenario(
    "Window control routing, preview isolation and explicit menu launch",
    async () => {
      await fresh({ apps: apps.slice(0, 3) });
      await button(s.minimize).click();
      await button(s.maximize).click();
      await button(s.restoreWindow).click();
      await button(s.close).click();
      for (const command of ["minimize", "maximize", "close"])
        expect(
          calls.some(
            (c) => c.method === "settingsWindow" && c.args[0] === command,
          ),
        ).toBe(true);
      await page.locator(".preview-card .slot").first().click();
      expect(calls.some((c) => c.method === "launch")).toBe(false);
      await expect(button(s.ask)).toHaveCount(0);
      await button(s.tryMenu).click();
      await expect(page.locator(".menu-shell")).toBeVisible();
      await button("Editor").click();
      expect(
        calls.some((c) => c.method === "launch" && c.args[0] === apps[0].id),
      ).toBe(true);
      await page.keyboard.press("Escape");
      expect(calls.some((c) => c.method === "hide")).toBe(true);
    },
  );
  await scenario(
    "Responsive guide/settings layouts, dark mode and high contrast",
    async () => {
      await fresh({ theme: "dark" });
      for (const width of [620, 1040, 1440]) {
        await page.setViewportSize({ width, height: 760 });
        for (const name of [s.helpGuide, s.menu, s.general, s.appearance]) {
          await navigate(name);
          expect(
            await page
              .locator(".settings-content")
              .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
            `${name} fits ${width}px`,
          ).toBe(true);
        }
      }
      await page.emulateMedia({ forcedColors: "active" });
      await navigate(s.helpGuide);
      await expect(button(s.helpGuide)).toBeVisible();
      await page.emulateMedia({ forcedColors: "none" });
      await page.setViewportSize({ width: 1040, height: 760 });
      await page.screenshot({ path: join(output, "guide-headless.png") });
      expect(errors).toEqual([]);
    },
  );
  await scenario(
    "Keyboard shortcut recording and invalid candidate",
    async () => {
      await fresh();
      await navigate(s.general);
      await button(s.change).click();
      await button(s.shortcutType).click();
      await page
        .getByLabel(s.shortcutCapture, { exact: true })
        .fill("nonsense");
      await expect(button(s.confirm)).toBeDisabled();
      await button(s.shortcutRecord).click();
      await page
        .getByLabel(s.shortcutCapture, { exact: true })
        .press("Control+Alt+L");
      await button(s.confirm).click();
      await saved("shortcut", "Ctrl+Alt+L");
    },
  );
  await scenario(
    "Extra app pages, app-action dismissal, pin picker and unpin",
    async () => {
      await fresh({ apps: apps.slice(0, 8) });
      await button(s.addApp).click();
      await button(s.cancel).click();
      const first = page
        .locator(".menu-controls > .selected-apps > li")
        .first();
      await first.locator("summary").click();
      await page.keyboard.press("Escape");
      await expect(first.locator("details")).not.toHaveAttribute("open");
      await first.locator("summary").click();
      await page.getByRole("heading", { level: 1 }).click();
      await expect(first.locator("details")).not.toHaveAttribute("open");
      await page.locator(".preview-card .wheel-page").click();
      await expect(page.locator(".preview-card .wheel-page")).toContainText(
        "2/2",
      );
      await page.getByRole("combobox", { name: s.showOnWheel }).focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Home");
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await saved("appSource", "running");
      await page.getByRole("combobox", { name: s.showOnWheel }).click();
      await page
        .getByRole("option", { name: /^Pinned \+ recently used/ })
        .click();
      await saved("appSource", "pinned-recent");
      await page
        .locator(".section-heading")
        .getByRole("button", { name: s.pinApp, exact: true })
        .click();
      await button(s.cancel).click();
      await first.locator("summary").click();
      await first
        .getByRole("button", { name: s.unpinApp, exact: true })
        .click();
      await saved("apps", apps.slice(1, 8));
    },
  );
  await scenario(
    "Launcher-only UI and retired assistant entry points",
    async () => {
      await fresh({
        showAsk: true,
        aiEnabled: true,
        cloudConsent: true,
        physicalInput: true,
      });
      for (const name of [s.menu, s.general, s.appearance, s.helpGuide]) {
        await navigate(name);
        await expect(
          page.getByRole("button", { name: s.ask, exact: true }),
        ).toHaveCount(0);
        await expect(page.locator(".settings-content")).not.toContainText(
          "Ask jinav",
        );
      }
      for (const method of [
        "prompt",
        "startTask",
        "saveKey",
        "testModel",
        "driverStatus",
        "windows",
      ]) {
        const result = await page.evaluate(
          (method) => window.jinav[method]({ goal: "Must not run" }),
          method,
        );
        expect(result.ok).toBe(false);
        expect(result.error).toContain("launcher-only");
      }
      expect(store.config.aiEnabled).toBe(false);
      expect(store.config.showAsk).toBe(false);
      expect(errors).toEqual([]);
    },
  );
  await scenario(
    "Comfortable default spacing keeps five wheel targets well separated",
    async () => {
      await fresh({
        apps: apps.slice(0, 4),
        appNames: "always",
        labelDirection: "radial",
      });
      await navigate(s.appearance);
      await expect(page.getByLabel(s.menuRadius, { exact: true })).toHaveValue(
        "80",
      );
      const clearances = await page
        .locator(".preview-card .radial")
        .evaluate((root) => {
          const scale = root.getBoundingClientRect().width / root.offsetWidth;
          const bounds = Array.from(root.querySelectorAll(".slot"), (node) =>
            node.getBoundingClientRect(),
          );
          return bounds.map((box, index) => {
            const next = bounds[(index + 1) % bounds.length];
            return (
              (Math.hypot(
                box.x + box.width / 2 - next.x - next.width / 2,
                box.y + box.height / 2 - next.y - next.height / 2,
              ) -
                box.width) /
              scale
            );
          });
        });
      for (const gap of clearances) expect(gap).toBeGreaterThanOrEqual(47.5);
      const topLabel = page.locator(".preview-card .wheel-label").first();
      expect(
        await topLabel.evaluate((node) =>
          node.style.transform.includes("rotate(-90deg)"),
        ),
      ).toBe(true);
      await page.screenshot({
        path: join(output, "spacious-wheel-headless.png"),
      });
    },
  );
  await scenario(
    "Readable captions at different angles and compact/spacious radii",
    async () => {
      await fresh({
        apps: apps.slice(0, 4),
        appNames: "always",
        labelDirection: "custom",
        labelAngle: -60,
      });
      await navigate(s.appearance);
      await expect(
        page.getByLabel("Maximum tilt", { exact: true }),
      ).toHaveValue("60");
      const changeRange = async (label, key, value, min, max, step) => {
        const control = page.getByLabel(label, { exact: true });
        await control.focus();
        await control.press(value === max ? "End" : "Home");
        await saved(key, value === max ? max : min);
        if (value !== max)
          for (let next = min + step; next <= value; next += step) {
            await control.press("ArrowRight");
            await saved(key, next);
          }
        await control.press("Tab");
      };
      for (const radius of [58, 80, 110]) {
        await changeRange(s.menuRadius, "menuRadius", radius, 58, 110, 2);
        for (const tilt of [0, 20, 35, 60, 90]) {
          await changeRange("Maximum tilt", "labelAngle", tilt, 0, 90, 5);
          const angles = await page
            .locator(".preview-card .wheel-label")
            .evaluateAll((nodes) =>
              nodes.map((node) =>
                Number(
                  node.style.transform.match(/rotate\(([-\d.]+)deg\)/)?.[1],
                ),
              ),
            );
          expect(angles[0]).toBe(tilt === 0 ? 0 : -tilt);
          const alignmentErrors = await page
            .locator(".preview-card .radial")
            .evaluate((root) => {
              const icons = Array.from(root.querySelectorAll(".slot"));
              return Array.from(root.querySelectorAll(".wheel-label")).map(
                (label, index) => {
                  const icon = icons[index];
                  if (!icon) return Infinity;
                  const a = label.getBoundingClientRect(),
                    b = icon.getBoundingClientRect();
                  const angle =
                    (Number(
                      label.style.transform.match(
                        /rotate\(([-\d.]+)deg\)/,
                      )?.[1],
                    ) *
                      Math.PI) /
                    180;
                  const dx = a.x + a.width / 2 - b.x - b.width / 2,
                    dy = a.y + a.height / 2 - b.y - b.height / 2;
                  return Math.abs(dx * Math.sin(angle) - dy * Math.cos(angle));
                },
              );
            });
          expect(alignmentErrors.every((error) => error < 0.5)).toBe(true);
          expect(
            angles.every(
              (angle) => Number.isFinite(angle) && Math.abs(angle) <= tilt,
            ),
          ).toBe(true);
          if (tilt > 0) {
            expect(angles.some((angle) => angle < 0)).toBe(true);
            expect(angles.some((angle) => angle > 0)).toBe(true);
          }
        }
      }
      await changeRange(s.menuRadius, "menuRadius", 60, 58, 110, 2);
      await changeRange("Maximum tilt", "labelAngle", 90, 0, 90, 5);
      await page.emulateMedia({ forcedColors: "none" });
      await page.screenshot({ path: join(output, "labels-headless.png") });
      await expect(button(s.ask)).toHaveCount(0);
      expect(errors).toEqual([]);
    },
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
  await writeFile(
    join(output, "report.json"),
    JSON.stringify(
      {
        environment:
          "Headless Chromium; production renderer + host validation + real disposable ConfigStore; OS/model boundaries simulated",
        browser: executablePath,
        browserVersion,
        host: {
          platform: platform(),
          architecture: arch(),
          release: release(),
        },
        nativeBoundaries:
          "Simulated. This command does not verify native desktop or real model end-to-end behaviour.",
        reports,
        pageErrors: errors,
        passed: reports.filter((r) => r.result === "passed").length,
        total: reports.length,
      },
      null,
      2,
    ),
  );
}
if (reports.some((r) => r.result === "failed") || errors.length)
  process.exitCode = 1;
