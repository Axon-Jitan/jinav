// Composes the four approved settings pages in a dedicated desktop window.
import { useEffect, useRef, useState } from "react";
import type { Bootstrap, SettingsPage } from "../shared/bridge";
import { strings as s } from "./strings";
import { useSettings } from "./useSettings";
import { MenuSettings } from "./MenuSettings";
import { GeneralSettings } from "./GeneralSettings";
import { WindowControls } from "./WindowControls";
import { BrandLogo } from "./BrandLogo";
import { SettingsIcon } from "./SettingsIcon";
import { HelpGuide } from "./HelpGuide";
export function SettingsPanel({
  bootstrap,
  route,
  onSaved,
  onError,
}: {
  bootstrap: Bootstrap;
  route?: { page: SettingsPage };
  onSaved: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const state = useSettings(bootstrap.config, onSaved, onError);
  const routedPage =
    route && route.page !== "menu" && route.page !== "ask"
      ? route.page
      : state.config.guideSeen
        ? "menu"
        : "help";
  const [navigation, setNavigation] = useState<{
    route?: { page: SettingsPage };
    page: SettingsPage;
  }>({ route, page: routedPage });
  const page = navigation.route === route ? navigation.page : routedPage;
  const setPage = (next: SettingsPage) => setNavigation({ route, page: next });
  const content = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (content.current) content.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [page]);
  const titles = {
    menu: s.menu,
    general: s.general,
    appearance: s.appearance,
    ask: s.ask,
    help: s.helpGuide,
  };
  const subtitles = {
    menu: s.menuSubtitle,
    general: s.generalSubtitle,
    appearance: s.appearanceSubtitle,
    ask: s.askSubtitle,
    help: s.guideSubtitle,
  };
  return (
    <section className="settings-layout">
      <header
        className="settings-window-titlebar"
        aria-label={`${s.name} ${s.settings}`}
      >
        <span>{s.name}</span>
        <WindowControls onError={onError} />
      </header>
      <aside className="settings-sidebar">
        <div className="brand">
          <BrandLogo />
          {s.name}
        </div>
        <p className="hint">{s.settings}</p>
        <div className="sidebar-caption">Your workspace</div>
        <nav aria-label={s.settings}>
          {(["menu", "general", "appearance"] as const).map((id) => (
            <button
              key={id}
              aria-current={page === id ? "page" : undefined}
              onClick={() => setPage(id)}
            >
              <SettingsIcon name={id} />
              {titles[id]}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button
            className="sidebar-help"
            aria-current={page === "help" ? "page" : undefined}
            onClick={() => setPage("help")}
          >
            <SettingsIcon name="help" />
            {s.helpGuide}
          </button>
          <small
            className="sidebar-status"
            role="status"
            data-error={Boolean(state.error)}
          >
            <span className="save-indicator" aria-hidden="true" />
            {state.error
              ? "Changes not saved"
              : state.busy
                ? "Saving changes…"
                : state.message || "Changes save automatically"}
          </small>
          <span className="sidebar-version">Your shortcuts. Your flow.</span>
        </div>
      </aside>
      <div ref={content} className="settings-content">
        <header className="settings-title">
          <div>
            <p className="settings-eyebrow">
              {page === "help" ? "Get to know jinav" : "Make it yours"}
            </p>
            <h1 ref={heading} tabIndex={-1}>
              {titles[page]}
            </h1>
            <p className="hint">{subtitles[page]}</p>
          </div>
        </header>
        {bootstrap.notice && (
          <p className="notice" role="status">
            {bootstrap.notice}
          </p>
        )}
        {page === "menu" ? (
          <MenuSettings state={state} />
        ) : page === "general" ? (
          <GeneralSettings state={state} />
        ) : page === "appearance" ? (
          <MenuSettings state={state} appearance />
        ) : (
          <HelpGuide
            config={state.config}
            busy={state.busy}
            onNavigate={setPage}
            onFinish={() =>
              void state.update({ guideSeen: true }).then((ok) => {
                if (ok) setPage("menu");
              })
            }
          />
        )}
      </div>
    </section>
  );
}
