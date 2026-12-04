// Verifies deterministic launch ranking independently of manual slots and activation.
import { expect, it } from "vitest";
import { appRanking, type AppUsage } from "./appRanking";
import { defaultConfig } from "./config";
const now = 1800000000000;
const apps = ["a", "b", "c", "d"].map((id) => ({
  id,
  name: id,
  path: id + ".exe",
}));
const usage: AppUsage[] = [
  { id: "a", launches: [now - 31 * 86400000], activated: now },
  { id: "b", launches: [now - 100, now - 200], activated: now - 500 },
  { id: "c", launches: [now - 100, now - 200], activated: now - 1000 },
];
it("ranks recent apps by latest recorded opening or activation without silently pinning selections", () => {
  expect(
    appRanking(
      { ...defaultConfig, appSource: "recent", apps: apps.slice(3) },
      apps,
      usage,
      [],
      now,
    ).map((e) => e.id),
  ).toEqual(["a", "b", "c"]);
});
it("expires old frequency counts and breaks ties by launch time then stable ID", () => {
  expect(
    appRanking(
      { ...defaultConfig, appSource: "frequent" },
      apps,
      usage,
      [],
      now,
    ).map((e) => e.id),
  ).toEqual(["b", "c"]);
});
it("never fills currently open from closed manual selections", () => {
  const config = { ...defaultConfig, appSource: "running" as const, apps };
  expect(
    appRanking(config, apps, usage, ["c", "b"], now).map((e) => e.id),
  ).toEqual(["b", "c"]);
  expect(appRanking(config, apps, usage, [], now)).toEqual([]);
  expect(config.apps).toEqual(apps);
});
it("keeps recent results independent and does not invent recents when history is empty", () => {
  const config = { ...defaultConfig, apps, appSource: "recent" as const };
  const result = appRanking(config, apps, usage, [], now);
  result.reverse();
  expect(config.apps.map((e) => e.id)).toEqual(["a", "b", "c", "d"]);
  expect(appRanking(config, apps, [], [], now)).toEqual([]);
});
it("keeps unused pinned apps first in manual order before changing recent apps", () => {
  const config = {
    ...defaultConfig,
    appSource: "pinned-recent" as const,
    apps: [apps[3], apps[0]].filter((e) => e !== undefined),
  };
  expect(appRanking(config, apps, usage, [], now).map((e) => e.id)).toEqual([
    "d",
    "a",
    "b",
    "c",
  ]);
  expect(appRanking(config, apps, [], [], now).map((e) => e.id)).toEqual([
    "d",
    "a",
  ]);
  expect(
    appRanking(
      config,
      apps,
      [...usage, { id: "c", launches: [now], activated: now }],
      [],
      now,
    ).map((e) => e.id),
  ).toEqual(["d", "a", "c", "b"]);
  expect(config.apps.map((e) => e.id)).toEqual(["d", "a"]);
});
it("keeps all pinned apps reachable across pages without duplicates", () => {
  const many = Array.from({ length: 12 }, (_, i) => ({
    id: `p${i}`,
    name: `App ${i}`,
    path: `${i}.exe`,
  }));
  const result = appRanking(
    {
      ...defaultConfig,
      appSource: "pinned-recent",
      apps: many,
      recentWheelSize: 18,
    },
    [...many, ...apps],
    usage,
    [],
    now,
  );
  expect(result.slice(0, 12)).toEqual(many);
  expect(new Set(result.map((e) => e.id)).size).toBe(result.length);
  expect(result.slice(12).map((e) => e.id)).toEqual(["a", "b", "c"]);
});
it("automatically evicts the least recently used unpinned app and lets returning apps re-enter", () => {
  const installed = Array.from({ length: 8 }, (_, i) => ({
    id: `a${i}`,
    name: `App ${i}`,
    path: `${i}.exe`,
  }));
  const history = installed.map((entry, i) => ({
    id: entry.id,
    launches: [i + 1],
    activated: i + 1,
  }));
  const config = {
    ...defaultConfig,
    appSource: "recent" as const,
    recentWheelSize: 3,
  };
  const first = appRanking(config, installed, history, [], now).map(
    (e) => e.id,
  );
  expect(first).toEqual(["a7", "a6", "a5"]);
  const changed = history.map((entry) =>
    entry.id === "a0" ? { ...entry, launches: [], activated: 100 } : entry,
  );
  expect(
    appRanking(config, installed, changed, [], now).map((e) => e.id),
  ).toEqual(["a0", "a7", "a6"]);
  expect(first).toEqual(["a7", "a6", "a5"]);
  expect(history).toHaveLength(8);
});
it("budgets automatic places after worker-chosen pins and never evicts pins", () => {
  const installed = Array.from({ length: 9 }, (_, i) => ({
    id: `a${i}`,
    name: `App ${i}`,
    path: `${i}.exe`,
  }));
  const history = installed.map((entry, i) => ({
    id: entry.id,
    launches: [i + 1],
    activated: i + 1,
  }));
  const pins = installed.slice(0, 2);
  const config = {
    ...defaultConfig,
    appSource: "pinned-recent" as const,
    recentWheelSize: 4,
    apps: pins,
  };
  expect(
    appRanking(config, installed, history, [], now).map((e) => e.id),
  ).toEqual(["a0", "a1", "a8", "a7"]);
  expect(
    appRanking({ ...config, recentWheelSize: 1 }, installed, history, [], now),
  ).toEqual(pins);
  expect(
    appRanking(
      { ...config, appSource: "selected" },
      installed,
      history,
      [],
      now,
    ),
  ).toEqual(pins);
});
