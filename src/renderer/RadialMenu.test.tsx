// Server rendering verifies labels/fallbacks without a browser or desktop interaction.
import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { RadialMenu } from "./RadialMenu";
import { defaultConfig } from "../shared/config";
vi.mock("./assets/settings.svg", () => ({ default: "settings.svg" }));
vi.mock("./BrandLogo", () => ({ BrandLogo: () => <span>jinav</span> }));
it("shows every caption without hover and retains an accessible name for iconless apps", () => {
  const html = renderToStaticMarkup(
    <RadialMenu
      config={{
        ...defaultConfig,
        appNames: "always",
        apps: [{ id: "sap", name: "SAP", path: "sap.exe" }],
      }}
      preview
      launch={() => {}}
      ask={() => {}}
    />,
  );
  expect(html.match(/class="wheel-label"/g)).toHaveLength(3);
  expect(html).toContain('aria-label="SAP"');
  expect(html).toContain('class="app-fallback"');
  expect(html).toContain("rotate(");
});
it("keeps hover and hidden settings free of permanent labels", () => {
  for (const appNames of ["hover", "hidden"] as const) {
    const html = renderToStaticMarkup(
      <RadialMenu
        config={{ ...defaultConfig, appNames }}
        preview
        launch={() => {}}
        ask={() => {}}
      />,
    );
    expect(html).not.toContain('class="wheel-label"');
  }
});
