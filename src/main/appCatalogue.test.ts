// Verifies launch requests resolve existing windows without opening duplicates.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { app } from "electron";
import { AppCatalogue } from "./appCatalogue";
import type { PlatformAdapter } from "../platform/platformAdapter";
vi.mock("electron", () => ({ app: { getFileIcon: vi.fn() } }));
beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.useRealTimers());
it("keeps cached apps available and ignores a timed-out discovery that returns late", async () => {
  vi.useFakeTimers();
  const first = {
    id: "first",
    name: "First",
    path: "first.exe",
    icon: "first-icon",
  };
  const next = {
    id: "next",
    name: "Next",
    path: "next.exe",
    icon: "next-icon",
  };
  let release: (entries: (typeof first)[]) => void = () => {};
  let signal: AbortSignal | undefined;
  const discover = vi
    .fn()
    .mockResolvedValueOnce([first])
    .mockImplementationOnce((input: AbortSignal) => {
      signal = input;
      return new Promise((resolve) => {
        release = resolve;
      });
    })
    .mockResolvedValueOnce([next]);
  const catalogue = new AppCatalogue(
    { discover } as unknown as PlatformAdapter,
    undefined,
    50,
  );
  await catalogue.discover();
  const refresh = catalogue.discover(true);
  await expect(catalogue.discover()).resolves.toEqual([first]);
  const rejected = expect(refresh).rejects.toThrow("took too long");
  await vi.advanceTimersByTimeAsync(51);
  await rejected;
  expect(signal?.aborted).toBe(true);
  await expect(catalogue.discover(true)).resolves.toEqual([next]);
  release([{ ...first, id: "stale", name: "Stale" }]);
  await Promise.resolve();
  await Promise.resolve();
  expect(catalogue.entries).toEqual([next]);
});
it("bounds icon lookup so saving app choices cannot wait forever for artwork", async () => {
  vi.useFakeTimers();
  vi.mocked(app.getFileIcon).mockImplementationOnce(
    () => new Promise(() => {}),
  );
  const entry = { id: "slow.exe", name: "Slow", path: "slow.exe" };
  const catalogue = new AppCatalogue({} as PlatformAdapter);
  const result = catalogue.icon(entry);
  await vi.advanceTimersByTimeAsync(4001);
  await expect(result).resolves.toEqual(entry);
});
it("merges legacy launch aliases without losing counts or retaining generic artwork", async () => {
  const raw = {
    id: "winword.exe",
    name: "WINWORD",
    path: "word.exe",
    icon: "generic",
  };
  const shortcut = {
    ...raw,
    id: "Word.lnk",
    name: "Word",
    icon: "registered-word",
  };
  const catalogue = new AppCatalogue({
    discover: async () => [raw, shortcut],
  } as unknown as PlatformAdapter);
  expect(await catalogue.discover()).toEqual([shortcut]);
  expect(
    catalogue.normalizeUsage([
      { id: raw.id, launches: [1, 2], activated: 3 },
      { id: shortcut.id, launches: [2, 4], activated: 5 },
    ]),
  ).toEqual([{ id: shortcut.id, launches: [1, 2, 4], activated: 5 }]);
  expect((await catalogue.icon(raw)).icon).toBe(shortcut.icon);
});
it("keeps distinct Store application identities when they share an executable", async () => {
  const first = {
    id: "aumid:package!First",
    name: "First",
    path: "host.exe",
    icon: "first",
  };
  const second = {
    ...first,
    id: "aumid:package!Second",
    name: "Second",
    icon: "second",
  };
  const catalogue = new AppCatalogue({
    discover: async () => [first, second],
  } as unknown as PlatformAdapter);
  expect(await catalogue.discover()).toEqual([first, second]);
  const missing = { ...first, id: "aumid:package!Removed", name: "Removed" };
  expect(catalogue.normalizeApps([missing])).toEqual([missing]);
});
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
