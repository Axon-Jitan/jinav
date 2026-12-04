// Applies live palette/motion preferences without waiting for a bootstrap reload.
import type { AppearancePreferences } from "../shared/bridge";
interface ThemeMedia {
  readonly matches: boolean;
  addEventListener(type: "change", listener: () => void): void;
  removeEventListener(type: "change", listener: () => void): void;
}
export function observeAppearance(
  initial: AppearancePreferences,
  root: { dataset: Record<string, string | undefined> },
  media: ThemeMedia,
  subscribe: (
    callback: (appearance: AppearancePreferences) => void,
  ) => () => void,
) {
  let current = initial;
  const apply = () => {
    root.dataset.theme =
      current.theme === "system"
        ? media.matches
          ? "dark"
          : "light"
        : current.theme;
    root.dataset.motion = current.reducedMotion ? "reduce" : "system";
  };
  apply();
  media.addEventListener("change", apply);
  const off = subscribe((appearance) => {
    current = appearance;
    apply();
  });
  return () => {
    media.removeEventListener("change", apply);
    off();
  };
}
