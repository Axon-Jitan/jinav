// Resolves installed application identities for launcher requests.
import { app } from "electron";
import { basename } from "node:path";
import type { PlatformAdapter } from "../platform/platformAdapter";
import type { AppEntry } from "../shared/config";
import type { UsageStore } from "./usageStore";
import type { AppUsage } from "../shared/appRanking";
async function fileIcon(entry: AppEntry, signal?: AbortSignal) {
  signal?.throwIfAborted();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const artwork = await Promise.race([
      app.getFileIcon(
        /\.lnk$/i.test(entry.id) ? entry.id : entry.path || entry.id,
        { size: "normal" },
      ),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("App icon timed out")), 4000);
      }),
    ]);
    signal?.throwIfAborted();
    return artwork.toDataURL();
  } finally {
    if (timer) clearTimeout(timer);
  }
}
export class AppCatalogue {
  entries: AppEntry[] = [];
  private loaded = false;
  private discovering: Promise<AppEntry[]> | undefined;
  private icons = new Map<string, AppEntry>();
  private aliases = new Map<string, string>();
  constructor(
    private readonly platform: PlatformAdapter,
    private readonly usage?: UsageStore,
    private readonly discoveryTimeoutMs = 45000,
  ) {}
  async discover(refresh = false) {
    if (this.loaded && !refresh) return this.entries;
    if (this.discovering) return this.discovering;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const request = Promise.race([
      this.readCatalogue(controller.signal),
      new Promise<AppEntry[]>((_, reject) => {
        timer = setTimeout(() => {
          const error = new Error(
            "Finding apps took too long. Try Refresh apps or browse for an app.",
          );
          controller.abort(error);
          reject(error);
        }, this.discoveryTimeoutMs);
      }),
    ]);
    this.discovering = request;
    try {
      return await request;
    } finally {
      if (timer) clearTimeout(timer);
      if (this.discovering === request) this.discovering = undefined;
    }
  }
  private async readCatalogue(signal: AbortSignal) {
    const groups = new Map<string, AppEntry[]>();
    const discovered = await this.platform.discover(signal);
    signal.throwIfAborted();
    for (const entry of discovered) {
      if (/jinav|uninstall|installer|helper|update/i.test(entry.name)) continue;
      // Separate packaged activities may share one executable but have distinct artwork.
      const identity = (
        entry.id.startsWith("aumid:") ? entry.id : entry.path || entry.id
      ).toLowerCase();
      const group = groups.get(identity) ?? [];
      group.push(entry);
      groups.set(identity, group);
    }
    const aliases = new Map<string, string>();
    const priority = (entry: AppEntry) =>
      /\.lnk$/i.test(entry.id) ? 0 : entry.id.startsWith("aumid:") ? 1 : 2;
    const entries = Array.from(groups.values(), (group) => {
      group.sort(
        (a, b) => priority(a) - priority(b) || a.id.localeCompare(b.id),
      );
      const preferred = group[0];
      if (!preferred) throw Error("Empty application identity group");
      for (const entry of group)
        aliases.set(entry.id.toLowerCase(), preferred.id);
      return {
        ...preferred,
        icon: preferred.icon ?? group.find((entry) => entry.icon)?.icon,
      };
    }).sort((a, b) => a.name.localeCompare(b.name));
    const enriched = await Promise.all(
      entries.map(async (entry) => {
        if (entry.icon) return entry;
        signal.throwIfAborted();
        try {
          return { ...entry, icon: await fileIcon(entry, signal) };
        } catch {
          signal.throwIfAborted();
          return entry;
        }
      }),
    );
    signal.throwIfAborted();
    // Commit a complete snapshot; cancelled/late discovery cannot replace it.
    this.aliases = aliases;
    this.icons.clear();
    this.entries = enriched;
    this.loaded = true;
    return this.entries;
  }
  normalizeUsage(history: readonly AppUsage[]): AppUsage[] {
    const merged = new Map<string, AppUsage>();
    for (const entry of history) {
      const id = this.aliases.get(entry.id.toLowerCase()) ?? entry.id;
      const previous = merged.get(id);
      merged.set(id, {
        id,
        launches: [
          ...new Set([...(previous?.launches ?? []), ...entry.launches]),
        ],
        activated: Math.max(previous?.activated ?? 0, entry.activated),
      });
    }
    return [...merged.values()];
  }
  normalizeApps(apps: readonly AppEntry[]): AppEntry[] {
    const seen = new Set<string>();
    return apps.flatMap((entry) => {
      const id = this.aliases.get(entry.id.toLowerCase()) ?? entry.id;
      const current =
        this.entries.find((candidate) => candidate.id === id) ??
        this.entries.find(
          (candidate) =>
            !entry.id.startsWith("aumid:") &&
            !candidate.id.startsWith("aumid:") &&
            entry.path &&
            candidate.path.toLowerCase() === entry.path.toLowerCase(),
        );
      const resolved = current ?? entry;
      if (seen.has(resolved.id)) return [];
      seen.add(resolved.id);
      return [resolved];
    });
  }
  async icon(entry: AppEntry) {
    const canonicalId = this.aliases.get(entry.id.toLowerCase()) ?? entry.id;
    const discovered =
      this.entries.find((candidate) => candidate.id === canonicalId) ??
      this.entries.find(
        (candidate) =>
          entry.path &&
          candidate.path.toLowerCase() === entry.path.toLowerCase(),
      );
    if (discovered?.icon) {
      const enriched = { ...entry, icon: discovered.icon };
      this.icons.set(entry.id, enriched);
      return enriched;
    }
    if (entry.icon && !discovered) return entry;
    const cached = this.icons.get(entry.id);
    if (cached && cached.path === entry.path && cached.name === entry.name)
      return cached;
    try {
      const enriched = {
        ...entry,
        icon: await fileIcon(entry),
      };
      this.icons.set(entry.id, enriched);
      return enriched;
    } catch {
      return entry;
    }
  }
  async launch(entry: AppEntry, windowId?: string) {
    const processName = basename(entry.path).toLowerCase();
    const windows = (await this.platform.windows()).filter(
      (w) => w.app.toLowerCase() === processName,
    );
    const target = windowId
      ? windows.find((w) => w.id === windowId)
      : windows[0];
    if (windowId && !target)
      throw Error("That window is no longer available. Choose again.");
    if (target) await this.platform.focus(target);
    else {
      await this.platform.launch(entry);
      if (!this.platform.subscribeEvents)
        await this.usage?.record(entry.id, true);
    }
    return [];
  }
}
