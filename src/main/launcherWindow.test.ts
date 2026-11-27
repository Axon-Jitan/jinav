// Exercises window lifecycle with in-memory Electron doubles; never opens native windows.
import { expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  handlers: new Map<
    string,
    (
      event: { preventDefault: () => void },
      input: { type: string; key: string },
    ) => void
  >(),
  show: vi.fn(),
  hide: vi.fn(),
  send: vi.fn(),
}));
vi.mock("electron", () => ({
  BrowserWindow: class {
    webContents = {
      on: (
        name: string,
        handler: (
          event: { preventDefault: () => void },
          input: { type: string; key: string },
        ) => void,
      ) => mocks.handlers.set(name, handler),
      setWindowOpenHandler: vi.fn(),
      isLoading: () => false,
      send: mocks.send,
    };
    on = vi.fn();
    loadFile = vi.fn();
    setBounds = vi.fn();
    focus = vi.fn();
    show = mocks.show;
    hide = mocks.hide;
    isVisible = () => false;
  },
  screen: {
    on: vi.fn(),
    getCursorScreenPoint: () => ({ x: 500, y: 500 }),
    getDisplayNearestPoint: () => ({
      workArea: { x: 0, y: 0, width: 1920, height: 1080 },
    }),
  },
}));
vi.mock("./settingsWindow", () => ({
  SettingsWindow: class {
    window = { hide: vi.fn() };
    show = vi.fn();
  },
}));
vi.mock("./wheelTooltip", () => ({
  WheelTooltip: class {
    hide = vi.fn();
    window = { hide: vi.fn() };
  },
}));
vi.mock("./windowBranding", () => ({ windowBranding: vi.fn() }));
vi.mock("./appRuntime", () => ({
  appRuntime: () => ({ resources: "resources", development: false }),
}));
vi.mock("./appIconPath", () => ({ appIconPath: () => "icon.png" }));
import { LauncherWindow } from "./launcherWindow";
import type { PlatformAdapter } from "../platform/platformAdapter";
const platform = { isWayland: false } as PlatformAdapter;
it("does not reveal a pending menu after the held shortcut is released", async () => {
  mocks.show.mockClear();
  const launcher = new LauncherWindow(platform);
  let resolve: ((apps: []) => void) | undefined;
  launcher.resolveApps = () =>
    new Promise((done) => {
      resolve = done;
    });
  const opening = launcher.show();
  await Promise.resolve();
  launcher.holdClose();
  if (!resolve) throw Error("Application resolution did not start");
  resolve([]);
  await opening;
  expect(mocks.show).not.toHaveBeenCalled();
});
it("Escape cancels a menu waiting for renderer readiness", async () => {
  mocks.show.mockClear();
  const launcher = new LauncherWindow(platform);
  let token: string | undefined;
  mocks.send.mockImplementation((_channel, _mode, value) => {
    token = value;
  });
  const opening = launcher.show();
  await Promise.resolve();
  await Promise.resolve();
  expect(token).toBeTypeOf("string");
  const preventDefault = vi.fn();
  mocks.handlers.get("before-input-event")?.(
    { preventDefault },
    { type: "keyDown", key: "Escape" },
  );
  if (!token) throw Error("View readiness was not requested");
  launcher.viewReady(token);
  await opening;
  expect(preventDefault).toHaveBeenCalledOnce();
  expect(mocks.show).not.toHaveBeenCalled();
});
