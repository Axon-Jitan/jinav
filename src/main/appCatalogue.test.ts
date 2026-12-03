// Verifies launch requests resolve existing windows without opening duplicates.
import { beforeEach, expect, it, vi } from "vitest";
import { app } from "electron";
import { AppCatalogue } from "./appCatalogue";
import type { PlatformAdapter } from "../platform/platformAdapter";
vi.mock("electron", () => ({ app: { getFileIcon: vi.fn() } }));
beforeEach(() => vi.clearAllMocks());
it("keeps registered Shell artwork and refreshes saved executable aliases", async () => {
  const entry = {
    id: "Word.lnk",
    name: "Word",
    path: "C:/Office/WINWORD.EXE",
    icon: "data:image/png;base64,bmF0aXZl",
  };
  const adapter: PlatformAdapter = {
    label: "fake",
    isWayland: false,
    executableSuffix: ".exe",
    discover: vi
      .fn()
      .mockResolvedValueOnce([entry])
      .mockResolvedValueOnce([
        { ...entry, icon: "data:image/png;base64,bmV3" },
      ]),
    windows: async () => [],
    launch: vi.fn(),
    focus: vi.fn(),
  };
  const catalogue = new AppCatalogue(adapter);
  await catalogue.discover();
  const saved = {
    id: "registry:word",
    name: "WINWORD",
    path: "c:/office/winword.exe",
    icon: "data:image/png;base64,Z2VuZXJpYw==",
  };
  expect(await catalogue.icon(saved)).toEqual({ ...saved, icon: entry.icon });
  expect(app.getFileIcon).not.toHaveBeenCalled();
  await catalogue.discover(true);
  expect((await catalogue.icon(saved)).icon).toBe("data:image/png;base64,bmV3");
});
it("uses shortcut custom icon registration before a generic executable fallback", async () => {
  vi.mocked(app.getFileIcon).mockResolvedValueOnce({
    toDataURL: () => "data:image/png;base64,c2hvcnRjdXQ=",
  } as Awaited<ReturnType<typeof app.getFileIcon>>);
  const adapter = {
    discover: async () => [],
    windows: async () => [],
  } as unknown as PlatformAdapter;
  const catalogue = new AppCatalogue(adapter);
  const entry = {
    id: "C:/Menu/Word.lnk",
    name: "Word",
    path: "C:/Office/WINWORD.EXE",
  };
  expect((await catalogue.icon(entry)).icon).toBe(
    "data:image/png;base64,c2hvcnRjdXQ=",
  );
  expect(app.getFileIcon).toHaveBeenCalledWith(entry.id, { size: "normal" });
});
it("prefers an exact registered app identity over another icon on the same executable", async () => {
  const catalogue = new AppCatalogue({} as PlatformAdapter);
  const first = {
    id: "aumid:package!First",
    name: "First",
    path: "host.exe",
    icon: "first-icon",
  };
  const second = {
    id: "aumid:package!Second",
    name: "Second",
    path: "host.exe",
    icon: "second-icon",
  };
  catalogue.entries = [first, second];
  expect((await catalogue.icon({ ...second, icon: "old" })).icon).toBe(
    "second-icon",
  );
});
it("refreshes discovery on request so removed apps do not remain cached", async () => {
  const entry = { id: "old", name: "Removed app", path: "old.exe" };
  const adapter: PlatformAdapter = {
    label: "fake",
    isWayland: false,
    executableSuffix: ".exe",
    discover: vi.fn().mockResolvedValueOnce([entry]).mockResolvedValueOnce([]),
    windows: async () => [],
    launch: vi.fn(),
    focus: vi.fn(),
  };
  const catalogue = new AppCatalogue(adapter);
  expect(await catalogue.discover()).toEqual([entry]);
  expect(await catalogue.discover()).toEqual([entry]);
  expect(await catalogue.discover(true)).toEqual([]);
  expect(adapter.discover).toHaveBeenCalledTimes(2);
});
it("activates the first native MRU window rather than opening duplicates", async () => {
  const windows = [
    { id: "1", app: "editor.exe", title: "First" },
    { id: "2", app: "editor.exe", title: "Second" },
  ];
  const adapter: PlatformAdapter = {
    label: "fake",
    isWayland: false,
    executableSuffix: ".exe",
    discover: async () => [],
    windows: async () => windows,
    launch: vi.fn(),
    focus: vi.fn(),
  };
  const catalogue = new AppCatalogue(adapter);
  const entry = { id: "C:/editor.exe", name: "Editor", path: "C:/editor.exe" };
  expect(await catalogue.launch(entry)).toEqual([]);
  expect(adapter.focus).toHaveBeenCalledWith(windows[0]);
  expect(adapter.launch).not.toHaveBeenCalled();
  await catalogue.launch(entry, "2");
  expect(adapter.focus).toHaveBeenCalledWith(windows[1]);
  expect(adapter.launch).not.toHaveBeenCalled();
});
it("rejects a stale chooser selection instead of opening another window", async () => {
  const adapter: PlatformAdapter = {
    label: "fake",
    isWayland: false,
    executableSuffix: ".exe",
    discover: async () => [],
    windows: async () => [],
    launch: vi.fn(),
    focus: vi.fn(),
  };
  await expect(
    new AppCatalogue(adapter).launch(
      { id: "editor", name: "Editor", path: "C:/editor.exe" },
      "old",
    ),
  ).rejects.toThrow("no longer available");
  expect(adapter.launch).not.toHaveBeenCalled();
});
