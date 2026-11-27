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
it("uses distinct latest launches for recent, including closed apps older than 30 days", () => {
  expect(
    appRanking(
      { ...defaultConfig, appSource: "recent", apps: apps.slice(3) },
      apps,
      usage,
      [],
      now,
    ).map((e) => e.id),
  ).toEqual(["b", "c", "a", "d"]);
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
it("fills history shortages without duplicates and returns an independent session list", () => {
  const config = { ...defaultConfig, apps, appSource: "recent" as const };
  const result = appRanking(config, apps, usage, [], now);
  result.reverse();
  expect(config.apps.map((e) => e.id)).toEqual(["a", "b", "c", "d"]);
  expect(appRanking(config, apps, [], [], now)).toEqual(apps);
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
    { ...defaultConfig, appSource: "pinned-recent", apps: many },
    [...many, ...apps],
    usage,
    [],
    now,
  );
  expect(result.slice(0, 12)).toEqual(many);
  expect(new Set(result.map((e) => e.id)).size).toBe(result.length);
  expect(result.slice(12).map((e) => e.id)).toEqual(["b", "c", "a"]);
});
