import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { defaultConfig, configSchema } from "../shared/config";
import { HelpGuide } from "./HelpGuide";

it("gives existing profiles a safe guide default without changing their choices", () => {
  const config = configSchema.parse({
    ...defaultConfig,
    guideSeen: undefined,
    theme: "dark",
  });
  expect(config.guideSeen).toBe(false);
  expect(config.theme).toBe("dark");
  expect(configSchema.safeParse({ ...config, guideSeen: "yes" }).success).toBe(
    false,
  );
});

it("explains the launcher without assistant features or per-control icons", () => {
  const html = renderToStaticMarkup(
    <HelpGuide
      config={defaultConfig}
      busy={false}
      onNavigate={() => {}}
      onFinish={() => {}}
    />,
  );
  for (const text of [
    "Welcome to jinav",
    "Press to toggle",
    "Press to open",
    "Hold to open",
    "Pinned + recently used",

    "Recent wheel size",
    "Open Appearance settings",
  ])
    expect(html).toContain(text);
  expect(html.match(/<details /g)).toHaveLength(5);
  expect(html).not.toContain('class="setting-info"');
  expect(html).not.toContain("Ask jinav");
});

it("keeps the guide readable after onboarding without repeating completion actions", () => {
  const html = renderToStaticMarkup(
    <HelpGuide
      config={{ ...defaultConfig, guideSeen: true }}
      busy={false}
      onNavigate={() => {}}
      onFinish={() => {}}
    />,
  );
  expect(html).toContain("Your quick reference");
  expect(html).not.toContain("Got it, customise my menu");
});
