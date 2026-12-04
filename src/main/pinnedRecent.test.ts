// Real config/history persistence with synthetic app metadata; never launches an app.
import { afterEach, expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { ConfigStore } from "./configStore";
import { UsageStore } from "./usageStore";
import { UsageTracker } from "./usageTracker";
import { AppCatalogue } from "./appCatalogue";
import { wheelSource } from "./wheelSource";
import { wheelPages } from "../shared/wheelPages";
import type { PlatformAdapter } from "../platform/platformAdapter";
vi.mock("electron", () => ({ app: { getFileIcon: vi.fn() } }));
let directory = "";
afterEach(async () => {
  if (!directory) return;
  if (!resolve(directory).startsWith(join(tmpdir(), "jinav-pinned-review-")))
    throw Error("Unexpected fixture directory");
  await rm(directory, { recursive: true, force: true });
  directory = "";
});
it("replaces the least-used automatic app on activation while retaining user pins and history", async () => {
  directory = await mkdtemp(join(tmpdir(), "jinav-pinned-review-"));
  const pin = {
    id: "pin",
    name: "Worker choice",
    path: "pin.exe",
    icon: "fixture",
  };
  const old = { id: "old", name: "Old use", path: "old.exe", icon: "fixture" };
  const returning = {
    id: "returning",
    name: "Returning app",
    path: "returning.exe",
    icon: "fixture",
  };
  const store = new ConfigStore(directory);
  await store.load();
  await store.save({
    ...store.config,
    appSource: "pinned-recent",
    recentWheelSize: 2,
    apps: [pin],
  });
  const usage = new UsageStore(directory);
  await usage.record(old.id, true, 1);
  const adapter = {
    discover: async () => [pin, old, returning],
  } as unknown as PlatformAdapter;
  const catalogue = new AppCatalogue(adapter);
  const source = wheelSource(store, catalogue, usage, adapter);
  expect((await source()).map((e) => e.id)).toEqual([pin.id, old.id]);
  const tracker = new UsageTracker(store, catalogue, usage, 1000);
  await tracker.accept({
    kind: "window",
    app: returning.path,
    id: "1",
    processId: "42-621355968000000000",
    activated: true,
  });
  expect((await source()).map((e) => e.id)).toEqual([pin.id, returning.id]);
  expect(usage.entries.find((e) => e.id === returning.id)?.launches).toEqual(
    [],
  );
  expect(usage.entries.find((e) => e.id === old.id)?.launches).toEqual([1]);
  expect(store.config.apps).toEqual([pin]);
});
it("keeps unused SAP pinned through live launch updates, restart and history clearing", async () => {
  directory = await mkdtemp(join(tmpdir(), "jinav-pinned-review-"));
  const sap = { id: "sap", name: "SAP", path: "sap.exe", icon: "sap-fixture" };
  const editor = {
    id: "editor",
    name: "Editor",
    path: "editor.exe",
    icon: "editor-fixture",
  };
  const adapter = {
    discover: async () => [sap, editor],
  } as unknown as PlatformAdapter;
  const catalogue = new AppCatalogue(adapter);
  await catalogue.discover();
  const store = new ConfigStore(directory);
  await store.load();
  await store.save({
    ...store.config,
    appSource: "pinned-recent",
    apps: [sap],
  });
  const usage = new UsageStore(directory);
  await usage.load();
  const changed = vi.fn();
  const tracker = new UsageTracker(store, catalogue, usage, 1000, changed);
  const source = wheelSource(store, catalogue, usage, adapter);
  const before = await source();
  expect(before.map((e) => e.id)).toEqual(["sap"]);
  await tracker.accept({
    kind: "window",
    app: editor.path,
    id: "1",
    processId: "42-621355968020000000",
    activated: true,
  });
  expect(changed).toHaveBeenCalledOnce();
  expect((await source()).map((e) => e.id)).toEqual(["sap", "editor"]);
  expect(before.map((e) => e.id)).toEqual(["sap"]);
  const restarted = new ConfigStore(directory);
  await restarted.load();
  const reloadedUsage = new UsageStore(directory);
  await reloadedUsage.load();
  expect(
    (await wheelSource(restarted, catalogue, reloadedUsage, adapter)()).map(
      (e) => e.id,
    ),
  ).toEqual(["sap", "editor"]);
  await reloadedUsage.clear();
  expect(
    (await wheelSource(restarted, catalogue, reloadedUsage, adapter)()).map(
      (e) => e.id,
    ),
  ).toEqual(["sap"]);
  expect(restarted.config.apps).toEqual([sap]);
  expect(restarted.config.allowedApps).toEqual([]);
});
it("keeps user pin order and makes overflow apps reachable on later pages", async () => {
  directory = await mkdtemp(join(tmpdir(), "jinav-pinned-review-"));
  const pins = Array.from({ length: 8 }, (_, i) => ({
    id: `pin-${i}`,
    name: `Pinned ${i}`,
    path: `${i}.exe`,
    icon: "fixture",
  }));
  const recent = {
    id: "recent",
    name: "Recent",
    path: "recent.exe",
    icon: "fixture",
  };
  const store = new ConfigStore(directory);
  await store.load();
  const ordered = [...pins].reverse();
  await store.save({
    ...store.config,
    appSource: "pinned-recent",
    recentWheelSize: 12,
    apps: ordered,
  });
  const usage = new UsageStore(directory);
  await usage.record(recent.id, true);
  const adapter = {
    discover: async () => [...pins, recent],
  } as unknown as PlatformAdapter;
  const catalogue = new AppCatalogue(adapter);
  const entries = await wheelSource(store, catalogue, usage, adapter)();
  expect(entries.map((e) => e.id)).toEqual([
    ...ordered.map((e) => e.id),
    recent.id,
  ]);
  expect(wheelPages(entries, 0).count).toBe(2);
  expect([
    ...wheelPages(entries, 0).apps,
    ...wheelPages(entries, 1).apps,
  ]).toEqual(entries);
});
