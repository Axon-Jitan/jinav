import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AppearanceSettings } from "./AppearanceSettings";
import { defaultConfig, configSchema, type Config } from "../shared/config";
function render(appNames: Config["appNames"]) {
  return renderToStaticMarkup(
    <AppearanceSettings
      state={{
        config: {
          ...defaultConfig,
          appNames,
          labelDirection: "custom",
          labelAngle: 45,
        },
        busy: false,
        error: "",
        message: "",
        update: vi.fn(async () => true),
        onError: vi.fn(),
      }}
      angle={45}
      onAngleChange={() => {}}
      onAngleCommit={() => {}}
      onAngleReset={() => {}}
    />,
  );
}
it("replaces the inert placement control with enabled direction and angle controls for Always show", () => {
  const html = render("always");
  expect(html).toContain('aria-label="Label direction"');
  expect(html).toContain('id="label-angle"');
  expect(html).toContain('value="45"');
  expect(html).toContain('min="0"');
  expect(html).toContain('max="90"');
  expect(html).toContain("Maximum tilt");
  expect(html).not.toContain('aria-label="Label position"');
  expect(html).not.toContain('disabled=""');
});
it("uses placement only for hover labels and hides label controls when names are hidden", () => {
  expect(render("hover")).toContain('aria-label="Label position"');
  expect(render("hover")).not.toContain('aria-label="Label direction"');
  expect(render("hidden")).not.toContain('aria-label="Label position"');
  expect(render("hidden")).not.toContain('aria-label="Label direction"');
  expect(
    configSchema.parse({
      ...defaultConfig,
      labelDirection: undefined,
      labelAngle: undefined,
    }),
  ).toMatchObject({ labelDirection: "radial", labelAngle: 0 });
  for (const labelAngle of [-91, 91, 2.5, "45"])
    expect(
      configSchema.safeParse({ ...defaultConfig, labelAngle }).success,
    ).toBe(false);
});
