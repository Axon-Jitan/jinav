// Server rendering only: no native windows or desktop input.
import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SettingsPanel } from "./SettingsPanel";
import { defaultConfig } from "../shared/config";
import { GeneralSettings } from "./GeneralSettings";
import { AskSettings } from "./AskSettings";
import type { SettingsState } from "./useSettings";
import { strings as s } from "./strings";
vi.mock("./MenuSettings", () => ({
  MenuSettings: () => <div>Page controls</div>,
}));
vi.mock("./BrandLogo", () => ({ BrandLogo: () => <span>Logo</span> }));
it("keeps one set of window controls in a title bar outside long scrolling content", () => {
  const html = renderToStaticMarkup(
    <SettingsPanel
      bootstrap={{
        config: defaultConfig,
        platform: "Windows",
        credential: "unconfigured",
        notice: "Long status message. ".repeat(100),
      }}
      onSaved={async () => {}}
      onError={() => {}}
    />,
  );
  const titlebar = html.indexOf('class="settings-window-titlebar"');
  const titlebarEnd = html.indexOf("</header>", titlebar);
  const content = html.indexOf('class="settings-content');
  expect(titlebar).toBeGreaterThan(-1);
  expect(titlebarEnd).toBeLessThan(content);
  expect(html.match(/class="window-controls"/g)).toHaveLength(1);
  const controls = html.slice(titlebar, titlebarEnd);
  for (const name of ["Minimize", "Maximize", "Close"])
    expect(controls).toContain(`aria-label="${name}"`);
  expect(html).toContain("Changes save automatically");
  expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  expect(html).toContain("Welcome to jinav");
  expect(html).not.toContain('class="setting-info"');
});

const state: SettingsState = {
  config: defaultConfig,
  busy: false,
  message: "",
  error: "",
  update: async () => true,
  onError: () => {},
};

it("redirects a retired assistant settings route to the launcher guide", () => {
  const html = renderToStaticMarkup(
    <SettingsPanel
      bootstrap={{
        config: defaultConfig,
        platform: "Windows",
        credential: "unconfigured",
        notice: "",
      }}
      route={{ page: "ask" }}
      onSaved={async () => {}}
      onError={() => {}}
    />,
  );
  expect(html).toContain("Help &amp; guide</h1>");
  expect(html).toContain("Welcome to jinav");
  expect(html).not.toContain(">Ask jinav</button>");
});

it("keeps activation, startup and keyboard controls in named preference groups", () => {
  const html = renderToStaticMarkup(<GeneralSettings state={state} />);
  expect(html.match(/class="settings-section" aria-labelledby=/g)).toHaveLength(
    3,
  );
  for (const label of [s.activationStyle, s.launchSignIn, s.startQuietly])
    expect(html).toContain(`aria-label="${label}"`);
  expect(html).toContain('value="hold"');
  expect(html).toContain("<kbd>Esc</kbd>");
});

it("keeps assistant permissions and safety controls available within the new groups", () => {
  const html = renderToStaticMarkup(
    <AskSettings
      state={{ ...state, config: { ...defaultConfig, aiEnabled: true } }}
      bootstrap={{
        config: defaultConfig,
        platform: "Windows",
        credential: "unconfigured",
        notice: "",
      }}
    />,
  );
  expect(html.match(/class="settings-section" aria-labelledby=/g)).toHaveLength(
    3,
  );
  for (const label of [
    s.enable,
    s.applicationAccess,
    s.physical,
    s.pauseMouse,
    s.keepHistory,
  ])
    expect(html).toContain(`aria-label="${label}"`);
  expect(html).toContain(s.alwaysRequired);
  expect(html).toContain(s.cloud);
  expect(html).toContain(s.openAsk);
});
