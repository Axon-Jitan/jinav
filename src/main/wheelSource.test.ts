import { expect, it, vi } from "vitest";
import { wheelSource } from "./wheelSource";
import { defaultConfig } from "../shared/config";
import type { ConfigStore } from "./configStore";
import type { AppCatalogue } from "./appCatalogue";
import type { UsageStore } from "./usageStore";
import type { PlatformAdapter } from "../platform/platformAdapter";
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
