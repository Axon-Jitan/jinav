// Verifies visual preferences validate safely for new and existing profiles.
import { expect, it } from "vitest";
import { configSchema, defaultConfig } from "./config";
it("defaults older profiles to six recent places and validates the configurable size", () => {
  expect(
    configSchema.parse({ ...defaultConfig, recentWheelSize: undefined })
      .recentWheelSize,
  ).toBe(6);
  for (const size of [0, -1, 25, 3.5, "6"])
    expect(
      configSchema.safeParse({ ...defaultConfig, recentWheelSize: size })
        .success,
    ).toBe(false);
  expect(
    configSchema.parse({ ...defaultConfig, recentWheelSize: 12 })
      .recentWheelSize,
  ).toBe(12);
});
it("defaults to hold-to-open but preserves an explicitly saved activation preference", () => {
  expect(defaultConfig.activationStyle).toBe("hold");
  expect(
    configSchema.parse({ ...defaultConfig, activationStyle: undefined })
      .activationStyle,
  ).toBe("hold");
  expect(
    configSchema.parse({ ...defaultConfig, activationStyle: "toggle" })
      .activationStyle,
  ).toBe("toggle");
  expect(
    configSchema.parse({ ...defaultConfig, activationStyle: "open" })
      .activationStyle,
  ).toBe("open");
});
it("adds compatible defaults when existing profiles omit appearance preferences", () => {
  const {
    theme,
    iconSize,
    labelPosition,
    menuBackground,
    appNames,
    activationStyle,
    ...old
  } = defaultConfig;
  expect(configSchema.parse(old)).toMatchObject({
    theme,
    iconSize,
    labelPosition,
    menuBackground,
    appNames,
    activationStyle,
  });
});
it("accepts real choices and rejects unsupported values", () => {
  expect(
    configSchema.parse({
      ...defaultConfig,
      theme: "dark",
      iconSize: "large",
      labelPosition: "bottom",
      menuBackground: "soft",
      appNames: "hidden",
      activationStyle: "open",
    }).theme,
  ).toBe("dark");
  expect(
    configSchema.safeParse({ ...defaultConfig, theme: "blue" }).success,
  ).toBe(false);
  expect(
    configSchema.safeParse({ ...defaultConfig, iconSize: "huge" }).success,
  ).toBe(false);
});

it("persists hold activation as a validated preference", () => {
  expect(
    configSchema.parse({ ...defaultConfig, activationStyle: "hold" })
      .activationStyle,
  ).toBe("hold");
});
it("validates permanent labels and pinned plus recent while preserving legacy defaults", () => {
  const config = configSchema.parse({
    ...defaultConfig,
    appNames: "always",
    appSource: "pinned-recent",
  });
  expect(config.appNames).toBe("always");
  expect(config.appSource).toBe("pinned-recent");
  expect(configSchema.parse(defaultConfig).appNames).toBe("hover");
});
