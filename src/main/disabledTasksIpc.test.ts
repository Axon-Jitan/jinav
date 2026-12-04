import { expect, it } from "vitest";
import { disabledTasksIpc } from "./disabledTasksIpc";
import { channels } from "../shared/bridge";
import { launcherOnlyConfig } from "../shared/launcherOnly";
import { defaultConfig } from "../shared/config";

it("revokes legacy assistant settings without mutating app order or the input", () => {
  const legacy = {
    ...defaultConfig,
    showAsk: true,
    aiEnabled: true,
    cloudConsent: true,
    physicalInput: true,
    apps: [{ id: "editor", name: "Editor", path: "editor.exe" }],
  };
  const result = launcherOnlyConfig(legacy);
  expect(result).toMatchObject({
    showAsk: false,
    aiEnabled: false,
    cloudConsent: false,
    physicalInput: false,
  });
  expect(result.apps).toEqual(legacy.apps);
  expect(result.shortcut).toBe(legacy.shortcut);
  expect(legacy.aiEnabled).toBe(true);
});
it("rejects all retired task operations and exposes only an idle task state", () => {
  const handlers = new Map<string, (value: unknown) => unknown>();
  disabledTasksIpc((channel, handler) => handlers.set(channel, handler));
  for (const [channel, handler] of handlers) {
    if (channel === channels.taskState)
      expect(handler(undefined)).toMatchObject({ phase: "idle" });
    else
      expect(() => handler({ goal: "Must not run" })).toThrow("launcher-only");
  }
  expect(handlers.size).toBe(11);
});
