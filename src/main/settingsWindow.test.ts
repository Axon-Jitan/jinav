import { beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  visible: false,
  minimized: false,
  maximized: false,
  events: new Map<string, (event: { preventDefault: () => void }) => void>(),
  quit: () => {},
}));
vi.mock("./appIconPath", () => ({ appIconPath: () => "icon.png" }));
vi.mock("electron", () => ({
  screen: {
    getPrimaryDisplay: () => ({ workArea: { width: 1600, height: 1000 } }),
  },
  app: {
    on: (_name: string, handler: () => void) => {
      state.quit = handler;
    },
  },
  BrowserWindow: class {
    webContents = {
      setWindowOpenHandler: vi.fn(),
      on: vi.fn(),
      isLoading: () => false,
      send: vi.fn(),
    };
    on(name: string, handler: (event: { preventDefault: () => void }) => void) {
      state.events.set(name, handler);
    }
    loadFile = vi.fn(async () => {});
    isMinimized = () => state.minimized;
    isMaximized = () => state.maximized;
    minimize = () => {
      state.minimized = true;
    };
    maximize = () => {
      state.maximized = true;
    };
    unmaximize = () => {
      state.maximized = false;
    };
    restore = () => {
      state.minimized = false;
    };
    show = () => {
      state.visible = true;
    };
    hide = () => {
      state.visible = false;
    };
    focus = vi.fn();
  },
}));
import { SettingsWindow } from "./settingsWindow";
beforeEach(() => {
  state.visible = false;
  state.minimized = false;
  state.maximized = false;
  state.events.clear();
});
it("routes minimize, maximize/restore and close to the window and can reopen it", async () => {
  const settings = new SettingsWindow();
  await settings.show("help");
  expect(state.visible).toBe(true);
  settings.control("minimize");
  expect(state.minimized).toBe(true);
  await settings.show();
  expect(state.minimized).toBe(false);
  expect(settings.control("maximize")).toEqual({ maximized: true });
  expect(settings.control("maximize")).toEqual({ maximized: false });
  settings.control("close");
  expect(state.visible).toBe(false);
  await settings.show("appearance");
  expect(state.visible).toBe(true);
});
it("closes Settings to the tray but permits application shutdown", () => {
  new SettingsWindow();
  state.visible = true;
  const preventDefault = vi.fn();
  state.events.get("close")?.({ preventDefault });
  expect(preventDefault).toHaveBeenCalledOnce();
  expect(state.visible).toBe(false);
  state.quit();
  preventDefault.mockClear();
  state.events.get("close")?.({ preventDefault });
  expect(preventDefault).not.toHaveBeenCalled();
});
