import { expect, it, vi } from "vitest";
import { wheelSource } from "./wheelSource";
import { defaultConfig } from "../shared/config";
import type { ConfigStore } from "./configStore";
import { AppCatalogue } from "./appCatalogue";
import type { UsageStore } from "./usageStore";
import type { PlatformAdapter } from "../platform/platformAdapter";
vi.mock("electron", () => ({ app: { getFileIcon: vi.fn() } }));
it("keeps the real Word shortcut icon in recents recorded under WINWORD.EXE", async () => {
  const executable = {
    id: "C:/Office/WINWORD.EXE",
    path: "C:/Office/WINWORD.EXE",
    name: "WINWORD",
    icon: "generic-exe-icon",
  };
  const shortcut = {
    ...executable,
    id: "C:/Menu/Word.lnk",
    name: "Word",
    icon: "word-icon",
  };
  const catalogue = new AppCatalogue({
    discover: async () => [executable, shortcut],
  } as unknown as PlatformAdapter);
  const history = [{ id: executable.id, launches: [1000], activated: 1000 }];
  const source = wheelSource(
    {
      config: { ...defaultConfig, appSource: "recent", apps: [executable] },
    } as ConfigStore,
    catalogue,
    { entries: history } as UsageStore,
    {} as PlatformAdapter,
  );
  expect(await source()).toEqual([shortcut]);
  expect(history).toEqual([
    { id: executable.id, launches: [1000], activated: 1000 },
  ]);
});
it("refreshes icons for already-selected apps without changing their order or identities", async () => {
  const apps = ["word", "excel"].map((id) => ({
    id,
    name: id,
    path: `${id}.exe`,
    icon: "old",
  }));
  const discover = vi.fn(async () => apps);
  const icon = vi.fn(async (entry) => ({ ...entry, icon: "registered-icon" }));
  const source = wheelSource(
    { config: { ...defaultConfig, apps } } as ConfigStore,
    { discover, icon } as unknown as AppCatalogue,
    { entries: [] } as unknown as UsageStore,
    {} as PlatformAdapter,
  );
  const result = await source();
  expect(discover).toHaveBeenCalledOnce();
  expect(result.map((e) => e.id)).toEqual(["word", "excel"]);
  expect(result.every((e) => e.icon === "registered-icon")).toBe(true);
  expect(apps.every((e) => e.icon === "old")).toBe(true);
});
