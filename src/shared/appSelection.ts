// Compares launcher aliases without conflating distinct packaged activities.
import type { AppEntry } from "./config";
export function sameApplication(a: AppEntry, b: AppEntry) {
  if (a.id === b.id) return true;
  if (a.id.startsWith("aumid:") || b.id.startsWith("aumid:")) return false;
  if (!a.path || !b.path) return false;
  const normalize = (path: string) =>
    /\.exe$/i.test(path) ? path.replace(/\\/g, "/").toLowerCase() : path;
  return normalize(a.path) === normalize(b.path);
}
export function includeApp(selected: readonly AppEntry[], entry: AppEntry) {
  return selected.some((app) => sameApplication(app, entry))
    ? [...selected]
    : [...selected, entry];
}
export function toggleAppSelection(
  selected: readonly AppEntry[],
  entry: AppEntry,
) {
  return selected.some((app) => sameApplication(app, entry))
    ? selected.filter((app) => !sameApplication(app, entry))
    : [...selected, entry];
}
export function toggleVisibleApps(
  selected: readonly AppEntry[],
  visible: readonly AppEntry[],
) {
  if (
    visible.length &&
    visible.every((entry) =>
      selected.some((app) => sameApplication(app, entry)),
    )
  )
    return selected.filter(
      (app) => !visible.some((entry) => sameApplication(app, entry)),
    );
  return visible.reduce<AppEntry[]>(
    (current, entry) => includeApp(current, entry),
    [...selected],
  );
}
