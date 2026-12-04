// Verifies native window/activation events count a primary process launch once.
import { expect, it, vi } from "vitest";
import { UsageTracker } from "./usageTracker";
import { ConfigStore } from "./configStore";
import type { UsageStore } from "./usageStore";
import type { AppCatalogue } from "./appCatalogue";
it("records new launches for pinned plus recent mode", async () => {
  const store = new ConfigStore("unused");
  store.config.appSource = "pinned-recent";
  const catalogue = {
    entries: [{ id: "word", name: "Word", path: "word.exe" }],
  } as unknown as AppCatalogue;
  const usage = {
    record: vi.fn().mockResolvedValue(undefined),
  } as unknown as UsageStore;
  const tracker = new UsageTracker(store, catalogue, usage, 1000);
  await tracker.accept({
    kind: "window",
    app: "word.exe",
    id: "1",
    processId: "42-621355968020000000",
    activated: true,
  });
  expect(usage.record).toHaveBeenCalledWith(
    "word",
    true,
    expect.any(Number),
    true,
  );
});
it("notifies Settings after metadata is persisted, without notifying in selected mode", async () => {
  const store = new ConfigStore("unused");
  store.config.appSource = "pinned-recent";
  const catalogue = {
    entries: [{ id: "sap", name: "SAP", path: "sap.exe" }],
  } as unknown as AppCatalogue;
  let acknowledge: (() => void) | undefined;
  const usage = {
    record: vi.fn(
      () =>
        new Promise<void>((done) => {
          acknowledge = done;
        }),
    ),
  } as unknown as UsageStore;
  const changed = vi.fn();
  const tracker = new UsageTracker(store, catalogue, usage, 1000, changed);
  const event = {
    kind: "window" as const,
    app: "sap.exe",
    id: "1",
    processId: "42-621355968020000000",
    activated: true,
  };
  const pending = tracker.accept(event);
  expect(changed).not.toHaveBeenCalled();
  if (!acknowledge) throw Error("History write was not requested");
  acknowledge();
  await pending;
  expect(changed).toHaveBeenCalledOnce();
  store.config.appSource = "selected";
  await tracker.accept({ ...event, processId: "43-621355968020000000" });
  expect(changed).toHaveBeenCalledOnce();
});
it("ignores pre-existing processes, helpers and repeated focus events as launches", async () => {
  const store = new ConfigStore("unused");
  store.config.appSource = "frequent";
  const catalogue = {
    entries: [{ id: "editor", name: "Editor", path: "C:/editor.exe" }],
  } as unknown as AppCatalogue;
  const usage = {
    record: vi.fn().mockResolvedValue(undefined),
  } as unknown as UsageStore;
  const tracker = new UsageTracker(store, catalogue, usage, 1000);
  const event = {
    kind: "window" as const,
    app: "C:/editor.exe",
    id: "1",
    processId: "42-621355968020000000",
    activated: true,
  };
  await tracker.accept(event);
  await tracker.accept(event);
  await tracker.accept({ ...event, id: "2" });
  expect(usage.record).toHaveBeenNthCalledWith(
    1,
    "editor",
    true,
    expect.any(Number),
    true,
  );
  expect(usage.record).toHaveBeenNthCalledWith(
    2,
    "editor",
    false,
    expect.any(Number),
    true,
  );
  expect(usage.record).toHaveBeenNthCalledWith(
    3,
    "editor",
    false,
    expect.any(Number),
    true,
  );
  await tracker.accept({ ...event, processId: "4-621355968000000000" });
  expect(usage.record).toHaveBeenLastCalledWith(
    "editor",
    false,
    expect.any(Number),
    true,
  );
  await tracker.accept({ ...event, app: "C:/helper.exe" });
  expect(usage.record).toHaveBeenCalledTimes(4);
  store.config.appSource = "selected";
  await tracker.accept({ ...event, processId: "43-621355968020000000" });
  expect(usage.record).toHaveBeenCalledTimes(4);
});
