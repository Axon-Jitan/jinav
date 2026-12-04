import { expect, it, vi } from "vitest";
import { observeAppearance } from "./appearance";
import type { AppearancePreferences } from "../shared/bridge";
it("updates the palette/motion immediately, follows OS changes only in System, and cleans up", () => {
  const root = { dataset: {} as Record<string, string | undefined> };
  let osChanged = () => {};
  let changed: (next: AppearancePreferences) => void = () => {};
  const unsubscribe = vi.fn();
  const media = {
    matches: true,
    addEventListener: vi.fn((_type, fn) => {
      osChanged = fn;
    }),
    removeEventListener: vi.fn(),
  };
  const off = observeAppearance(
    { theme: "light", reducedMotion: false },
    root,
    media,
    (callback) => {
      changed = callback;
      return unsubscribe;
    },
  );
  expect(root.dataset).toEqual({ theme: "light", motion: "system" });
  changed({ theme: "dark", reducedMotion: true });
  expect(root.dataset).toEqual({ theme: "dark", motion: "reduce" });
  media.matches = false;
  osChanged();
  expect(root.dataset.theme).toBe("dark");
  changed({ theme: "system", reducedMotion: false });
  expect(root.dataset.theme).toBe("light");
  media.matches = true;
  osChanged();
  expect(root.dataset.theme).toBe("dark");
  off();
  expect(unsubscribe).toHaveBeenCalledOnce();
  expect(media.removeEventListener).toHaveBeenCalledWith("change", osChanged);
});
