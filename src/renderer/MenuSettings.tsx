// Renders source selection and editable manual slots with a live wheel preview.
import { useEffect, useState, useRef } from "react";
import type { AppEntry } from "../shared/config";
import type { SettingsState } from "./useSettings";
import { AppPicker } from "./AppPicker";
import { RadialMenu } from "./RadialMenu";
import { SettingRow } from "./SettingRow";
import { strings as s } from "./strings";
import { SourceSelector } from "./SourceSelector";
import { ConfirmDialog } from "./ConfirmDialog";
import { readableLabelTilt } from "../shared/wheelLabels";
import { RadiusControl } from "./RadiusControl";
import { AppearanceSettings } from "./AppearanceSettings";
import { sameApplication, includeApp } from "../shared/appSelection";
export function MenuSettings({
  state,
  appearance = false,
}: {
  state: SettingsState;
  appearance?: boolean;
}) {
  const c = state.config;
  const onError = state.onError;
  const [picker, setPicker] = useState(false);
  const [derived, setDerived] = useState<AppEntry[]>([]);
  const [dragged, setDragged] = useState<number>();
  const appActionsRoot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      for (const menu of appActionsRoot.current?.querySelectorAll<HTMLDetailsElement>(
        ".app-actions[open]",
      ) ?? [])
        if (!menu.contains(event.target as Node)) menu.open = false;
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);
  const [clear, setClear] = useState(false);
  const [radius, setRadius] = useState(c.menuRadius);
  const radiusSaving = useRef(false);
  const [angle, setAngle] = useState(readableLabelTilt(c.labelAngle));
  const angleSaving = useRef(false);
  const saveAngle = (value: number) => {
    if (angleSaving.current || value === c.labelAngle || state.busy) return;
    angleSaving.current = true;
    void state
      .update({ labelAngle: value })
      .then((ok) => {
        if (!ok) setAngle(readableLabelTilt(c.labelAngle));
      })
      .finally(() => {
        angleSaving.current = false;
      });
  };
  const commitRadius = () => {
    if (radiusSaving.current || radius === c.menuRadius || state.busy) return;
    radiusSaving.current = true;
    void state
      .update({ menuRadius: radius })
      .then((ok) => {
        if (!ok) setRadius(c.menuRadius);
      })
      .finally(() => {
        radiusSaving.current = false;
      });
  };
  useEffect(() => {
    let alive = true;
    let revision = 0;
    const refresh = () => {
      const request = ++revision;
      void window.jinav
        .wheelApps()
        .then((r) => {
          if (!alive || request !== revision) return;
          if (r.ok) setDerived(r.value);
          else onError(r.error);
        })
        .catch(() => {
          if (alive && request === revision)
            onError(
              "The app list could not be refreshed. Open Settings again to retry.",
            );
        });
    };
    refresh();
    const off = window.jinav.onWheelChanged(refresh);
    return () => {
      alive = false;
      off();
    };
  }, [c, onError]);
  const selectedApps = c.apps.map((entry) => ({
    ...entry,
    icon:
      derived.find((candidate) => sameApplication(candidate, entry))?.icon ??
      entry.icon,
  }));
  const entries = c.appSource === "selected" ? selectedApps : derived;
  const hybrid = c.appSource === "pinned-recent";
  const uniquePins = c.apps.reduce<AppEntry[]>(
    (current, entry) => includeApp(current, entry),
    [],
  ).length;
  const editable = c.appSource === "selected" || hybrid;
  const listedEntries = editable ? selectedApps : entries;
  const recentEntries = hybrid
    ? entries.filter(
        (entry) => !c.apps.some((pin) => sameApplication(pin, entry)),
      )
    : [];
  const reorder = (from: number, to: number) => {
    if (
      !editable ||
      state.busy ||
      from === to ||
      !Number.isInteger(from) ||
      !Number.isInteger(to) ||
      from < 0 ||
      to < 0 ||
      from >= c.apps.length ||
      to >= c.apps.length
    )
      return;
    const apps = [...c.apps];
    const entry = apps.splice(from, 1)[0];
    if (entry) {
      apps.splice(to, 0, entry);
      void state.update({ apps });
    }
  };
  return (
    <>
      {!appearance && (
        <SettingRow title={s.showOnWheel} hint={s.sourceHint}>
          <SourceSelector
            value={c.appSource}
            disabled={state.busy}
            onChange={(appSource) => void state.update({ appSource })}
          />
        </SettingRow>
      )}
      {!appearance && ["recent", "pinned-recent"].includes(c.appSource) && (
        <SettingRow title={s.recentWheelSize} hint={s.recentWheelSizeHint}>
          <select
            aria-label={s.recentWheelSize}
            value={c.recentWheelSize}
            disabled={state.busy}
            onChange={(e) =>
              void state.update({ recentWheelSize: Number(e.target.value) })
            }
          >
            {Array.from({ length: 24 }, (_, index) => index + 1).map(
              (count) => (
                <option key={count} value={count}>
                  {count} {count === 1 ? "app" : "apps"}
                </option>
              ),
            )}
          </select>
        </SettingRow>
      )}
      <div className={`menu-columns ${appearance ? "appearance-columns" : ""}`}>
        <div className="menu-controls" ref={appActionsRoot}>
          {appearance ? (
            <>
              <h2 className="section-label">{s.menu}</h2>
              <RadiusControl
                value={radius}
                disabled={state.busy}
                onChange={setRadius}
                onCommit={commitRadius}
              />
              <AppearanceSettings
                state={state}
                angle={angle}
                onAngleChange={setAngle}
                onAngleCommit={() => saveAngle(angle)}
                onAngleReset={() => {
                  setAngle(0);
                  saveAngle(0);
                }}
              />
              <h2 className="section-label">{s.feel}</h2>
              <SettingRow
                title={s.animation}
                hint="System follows your computer's motion preference. Reduced turns off fades and color transitions."
              >
                <select
                  aria-label={s.animation}
                  disabled={state.busy}
                  value={c.reducedMotion ? "reduced" : "system"}
                  onChange={(e) =>
                    void state.update({
                      reducedMotion: e.target.value === "reduced",
                    })
                  }
                >
                  <option value="system">{s.system}</option>
                  <option value="reduced">{s.motion}</option>
                </select>
              </SettingRow>
            </>
          ) : (
            <>
              <div className="section-heading">
                <div>
                  <h2>{hybrid ? s.pinnedApps : s.sourceNames[c.appSource]}</h2>
                  <p className="hint">
                    {hybrid
                      ? s.pinnedHint
                      : c.appSource === "selected"
                        ? s.dragHint
                        : s.sourceDescriptions[c.appSource]}
                  </p>
                </div>
                {editable && (
                  <button disabled={state.busy} onClick={() => setPicker(true)}>
                    {hybrid ? s.pinApp : s.addApp}
                  </button>
                )}
              </div>
              <ol className="selected-apps">
                {listedEntries.map((entry, index) => (
                  <li
                    key={entry.id}
                    draggable={editable && !state.busy}
                    onDragStart={() => setDragged(index)}
                    onDragEnd={() => setDragged(undefined)}
                    onDragOver={(e) => {
                      if (editable && !state.busy && dragged !== undefined)
                        e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragged !== undefined) reorder(dragged, index);
                      setDragged(undefined);
                    }}
                  >
                    <span className="app-number">{index + 1}</span>
                    <span className="small-icon">
                      {entry.icon ? (
                        <img src={entry.icon} alt="" />
                      ) : (
                        entry.name.slice(0, 1)
                      )}
                    </span>
                    <span className="app-name">{entry.name}</span>
                    {editable && (
                      <details
                        className="app-actions"
                        name="jinav-app-actions"
                        onClick={(event) => {
                          if ((event.target as HTMLElement).closest("button"))
                            event.currentTarget.open = false;
                        }}
                        onKeyDown={(event) => {
                          if (
                            event.key === "Escape" &&
                            event.currentTarget.open
                          ) {
                            event.preventDefault();
                            event.stopPropagation();
                            event.currentTarget.open = false;
                            event.currentTarget
                              .querySelector("summary")
                              ?.focus();
                          }
                        }}
                      >
                        <summary aria-label={`${s.change} ${entry.name}`}>
                          ⋯
                        </summary>
                        <div>
                          <button
                            disabled={state.busy || index === 0}
                            onClick={() => reorder(index, index - 1)}
                          >
                            {s.up}
                          </button>
                          <button
                            disabled={state.busy || index === c.apps.length - 1}
                            onClick={() => reorder(index, index + 1)}
                          >
                            {s.down}
                          </button>
                          <button
                            disabled={state.busy}
                            onClick={() =>
                              void state.update({
                                apps: c.apps.filter((e) => e.id !== entry.id),
                              })
                            }
                          >
                            {hybrid ? s.unpinApp : s.remove}
                          </button>
                        </div>
                      </details>
                    )}
                  </li>
                ))}
              </ol>
              {!listedEntries.length && (
                <div className="settings-empty">
                  <h3>
                    {editable
                      ? hybrid
                        ? "Keep your essentials close"
                        : "Make room for your favourites"
                      : "Your apps will appear here"}
                  </h3>
                  <p className="hint">
                    {c.appSource === "running"
                      ? s.noRunning
                      : c.appSource === "recent"
                        ? s.noRecentApps
                        : editable
                          ? "Choose an installed app to get started. You can change the order any time."
                          : s.none}
                  </p>
                  {editable && (
                    <button
                      className="primary"
                      disabled={state.busy}
                      onClick={() => setPicker(true)}
                    >
                      {hybrid ? s.pinApp : s.addApp}
                    </button>
                  )}
                </div>
              )}
              {hybrid && (
                <section className="dynamic-apps">
                  <h2 className="section-label">{s.dynamicApps}</h2>
                  <ol className="selected-apps">
                    {recentEntries.map((entry) => (
                      <li key={entry.id}>
                        <span className="small-icon">
                          {entry.icon ? (
                            <img src={entry.icon} alt="" />
                          ) : (
                            entry.name.slice(0, 1)
                          )}
                        </span>
                        <span className="app-name">{entry.name}</span>
                        <button
                          disabled={state.busy}
                          onClick={() =>
                            void state.update({
                              apps: includeApp(c.apps, entry),
                            })
                          }
                        >
                          {s.pinApp}
                        </button>
                      </li>
                    ))}
                  </ol>
                  {!recentEntries.length && (
                    <p className="hint">
                      {uniquePins >= c.recentWheelSize
                        ? s.noRecentSpace
                        : s.noRecentApps}
                    </p>
                  )}
                </section>
              )}
              {c.appSource !== "selected" && (
                <div className="ranking-note">
                  <p className="hint">{s.rankingPrivacy}</p>
                  {["recent", "frequent", "pinned-recent"].includes(
                    c.appSource,
                  ) && (
                    <button onClick={() => setClear(true)}>
                      {s.clearAppHistory}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
        <aside className="preview-card" aria-label="Menu preview">
          <div className="preview-heading">
            <span>{s.preview}</span>
            <span className="preview-badge">Live</span>
          </div>
          <div className="preview-stage">
            <RadialMenu
              config={appearance ? { ...c, labelAngle: angle } : c}
              apps={entries}
              preview
              radius={appearance ? radius : c.menuRadius}
              launch={() => {}}
              ask={() => {}}
            />
          </div>
          <div className="preview-footer">
            <small>{entries.length > 6 ? s.wheelPagesHint : s.compact}</small>
            <button
              onClick={() =>
                void window.jinav.tryMenu().then((result) => {
                  if (!result.ok) onError(result.error);
                })
              }
            >
              {s.tryMenu}
            </button>
            <p className="hint">{s.tryMenuHint}</p>
          </div>
        </aside>
      </div>
      {picker && (
        <AppPicker
          selected={selectedApps}
          onClose={() => setPicker(false)}
          onError={state.onError}
          onConfirm={(apps) => state.update({ apps })}
        />
      )}
      {clear && (
        <ConfirmDialog
          title={s.clearAppHistory}
          message={s.clearAppConfirm}
          onClose={() => setClear(false)}
          onConfirm={() =>
            void window.jinav.clearAppHistory().then((r) => {
              if (!r.ok) state.onError(r.error);
              else {
                void window.jinav.wheelApps().then((apps) => {
                  if (apps.ok) setDerived(apps.value);
                  else state.onError(apps.error);
                });
                setClear(false);
              }
            })
          }
        />
      )}
    </>
  );
}
