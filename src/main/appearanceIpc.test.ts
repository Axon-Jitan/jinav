// Real settings writes with in-memory window/shortcut doubles; no desktop interaction.
import { afterEach, expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { launcherIpc } from "./launcherIpc";
import { ConfigStore } from "./configStore";
import { channels } from "../shared/bridge";
import type { Config, AppEntry } from "../shared/config";
import type { AppCatalogue } from "./appCatalogue";
import type { ShortcutRegistrar } from "./shortcutRegistrar";
import type { LauncherWindow } from "./launcherWindow";
import type { PlatformAdapter } from "../platform/platformAdapter";
vi.mock("electron", () => ({
  app: { setLoginItemSettings: vi.fn() },
  dialog: {},
}));
let directory = "";
afterEach(async () => {
  if (!directory) return;
  if (!resolve(directory).startsWith(join(tmpdir(), "jinav-appearance-")))
    throw Error("Unexpected fixture directory");
  await rm(directory, { recursive: true, force: true });
  directory = "";
});
async function setup() {
  directory = await mkdtemp(join(tmpdir(), "jinav-appearance-"));
  const store = new ConfigStore(directory);
  await store.load();
  const handlers = new Map<string, (payload: unknown) => unknown>();
  const replace = vi.fn(() => false),
    appearanceChanged = vi.fn();
  launcherIpc(
    (channel, handler) => {
      handlers.set(channel, handler);
    },
    store,
    {
      entries: [],
      icon: async (entry: AppEntry) => entry,
    } as unknown as AppCatalogue,
    { replace } as unknown as ShortcutRegistrar,
    { appearanceChanged } as unknown as LauncherWindow,
    {} as PlatformAdapter,
  );
  const save = async (patch: Partial<Config>) => {
    const handler = handlers.get(channels.saveConfig);
    if (!handler) throw Error("No save handler");
    return handler({ ...store.config, ...patch });
  };
  return { store, save, replace, appearanceChanged };
}
it("persists guide completion without registering shortcuts or enabling AI", async () => {
  const { store, save, replace } = await setup();
  await save({ guideSeen: true });
  const reloaded = new ConfigStore(directory);
  await reloaded.load();
  expect(reloaded.config.guideSeen).toBe(true);
  expect(reloaded.config.aiEnabled).toBe(false);
  expect(replace).not.toHaveBeenCalled();
  expect(store.config.shortcut).toBe(reloaded.config.shortcut);
});
it("cannot re-enable the retired assistant through a stale settings payload", async () => {
  const { store, save } = await setup();
  await save({
    showAsk: true,
    aiEnabled: true,
    cloudConsent: true,
    physicalInput: true,
  });
  expect(store.config).toMatchObject({
    showAsk: false,
    aiEnabled: false,
    cloudConsent: false,
    physicalInput: false,
  });
});
it("saves appearance with an unavailable unchanged shortcut/hold monitor and notifies after persistence", async () => {
  const { store, save, replace, appearanceChanged } = await setup();
  expect(store.inputMonitoring).toBe(false);
  await expect(
    save({
      theme: "dark",
      reducedMotion: true,
      appNames: "always",
      labelDirection: "custom",
      labelAngle: 45,
    }),
  ).resolves.toBe("Settings saved");
  expect(replace).not.toHaveBeenCalled();
  expect(appearanceChanged).toHaveBeenCalledWith(
    expect.objectContaining({ theme: "dark", reducedMotion: true }),
  );
  const reloaded = new ConfigStore(directory);
  await reloaded.load();
  expect(reloaded.config).toMatchObject({
    theme: "dark",
    labelDirection: "custom",
    labelAngle: 45,
    reducedMotion: true,
  });
});
it("still rejects a new unavailable hold shortcut without changing saved preferences", async () => {
  const { store, save, appearanceChanged } = await setup();
  await expect(save({ shortcut: "Ctrl+J" })).rejects.toThrow(
    "keyboard monitoring",
  );
  expect(store.config.theme).toBe("light");
  expect(appearanceChanged).not.toHaveBeenCalled();
});
