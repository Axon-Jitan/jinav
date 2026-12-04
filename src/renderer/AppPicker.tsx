// Searchable, staged native app choices with independent close and recovery controls.
import { useLayoutEffect, useRef, useState } from "react";
import type { AppEntry } from "../shared/config";
import { strings as s } from "./strings";
import { useAppPicker } from "./useAppPicker";
import { appDisplayName } from "../shared/appDisplayName";
import { CloseIcon } from "./CloseIcon";
export function AppPicker({
  selected,
  purpose = "launcher",
  onConfirm,
  onClose,
  onError,
}: {
  selected: readonly AppEntry[];
  purpose?: "launcher" | "permissions";
  onConfirm: (apps: AppEntry[]) => Promise<boolean>;
  onClose: () => void;
  onError: (message: string) => void;
}) {
  const state = useAppPicker(selected, onError);
  const dialog = useRef<HTMLDialogElement>(null),
    search = useRef<HTMLInputElement>(null);
  const closed = useRef(false),
    committing = useRef(false);
  const [saveError, setSaveError] = useState("");
  const close = () => {
    if (closed.current) return;
    closed.current = true;
    onClose();
  };
  useLayoutEffect(() => {
    closed.current = false;
    const previous = document.activeElement,
      current = dialog.current;
    current?.showModal();
    return () => {
      closed.current = true;
      current?.close();
      if (
        previous instanceof HTMLElement &&
        previous.isConnected &&
        !current?.contains(previous)
      )
        previous.focus();
    };
  }, []);
  const save = async () => {
    if (committing.current || !state.changed) return;
    committing.current = true;
    state.setSaving(true);
    setSaveError("");
    try {
      const ok = await onConfirm(state.staged);
      if (closed.current) return;
      if (ok) close();
      else
        setSaveError(
          "Your selection could not be saved. Try again or refresh the app list.",
        );
    } catch (reason) {
      if (!closed.current)
        setSaveError(
          reason instanceof Error
            ? reason.message
            : "Your selection could not be saved. Please try again.",
        );
    } finally {
      if (!closed.current) {
        committing.current = false;
        state.setSaving(false);
      }
    }
  };
  return (
    <dialog
      ref={dialog}
      className="app-picker"
      aria-labelledby="picker-title"
      aria-describedby="picker-description"
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
    >
      <header className="picker-header">
        <div>
          <p className="picker-eyebrow">
            {purpose === "launcher" ? "Make it yours" : "Application access"}
          </p>
          <h2 id="picker-title">
            {purpose === "launcher" ? s.pickerTitle : s.allowedApps}
          </h2>
          <p id="picker-description" className="hint">
            {purpose === "launcher" ? s.pickerDescription : s.pickerPermission}
          </p>
        </div>
        <button
          type="button"
          className="picker-close"
          aria-label={s.close}
          title={s.close}
          onClick={close}
        >
          <CloseIcon />
        </button>
      </header>
      <div className="picker-search">
        <svg
          viewBox="0 0 20 20"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <circle cx="8.5" cy="8.5" r="5.5" />
          <path d="m13 13 4 4" strokeLinecap="round" />
        </svg>
        <input
          ref={search}
          autoFocus
          aria-label={s.search}
          placeholder={s.pickerSearch}
          value={state.query}
          onChange={(e) => state.setQuery(e.target.value)}
        />
        {state.query && (
          <button
            type="button"
            aria-label={s.clearSearch}
            onClick={() => {
              state.setQuery("");
              search.current?.focus();
            }}
          >
            <CloseIcon />
          </button>
        )}
      </div>
      <section className="picker-selection" aria-label={s.selectedApps}>
        {state.staged.length === 0 ? (
          <span className="hint">
            Select an app below to add it to your wheel.
          </span>
        ) : (
          state.staged.map((entry) => (
            <button
              type="button"
              className="picker-chip"
              key={entry.id}
              disabled={state.saving}
              aria-label={`${s.remove} ${appDisplayName(entry.name)}`}
              onClick={() => state.toggle(entry)}
            >
              {entry.icon ? (
                <img src={entry.icon} alt="" />
              ) : (
                <span className="chip-initial" aria-hidden="true">
                  {entry.name.slice(0, 1)}
                </span>
              )}
              <span className="chip-name">{appDisplayName(entry.name)}</span>
              <CloseIcon />
            </button>
          ))
        )}
      </section>
      <div className="picker-list-heading">
        <div>
          <span>
            {state.query.trim()
              ? s.searchResults
              : state.showUtilities
                ? s.allInstalledApps
                : s.installedApps}
          </span>
          {!state.loading && (
            <span className="picker-count">{state.entries.length}</span>
          )}
        </div>
        <div className="picker-list-actions">
          <button
            type="button"
            className="text-button"
            aria-label="Refresh apps"
            disabled={state.refreshing || state.saving}
            onClick={state.refresh}
          >
            {state.refreshing ? "Refreshing..." : "Refresh"}
          </button>
          <button
            type="button"
            className="text-button"
            disabled={state.loading || state.saving || !state.entries.length}
            onClick={state.selectShown}
          >
            {state.allShownSelected ? s.deselectShown : s.selectShown}
          </button>
        </div>
      </div>
      <div className="picker-list" aria-busy={state.loading}>
        {state.error && (
          <div className="picker-feedback" role="alert">
            <strong>Could not refresh apps</strong>
            <p>{state.error}</p>
            <button
              type="button"
              onClick={state.refresh}
              disabled={state.refreshing}
            >
              Try again
            </button>
          </div>
        )}
        {saveError && (
          <div className="picker-feedback" role="alert">
            {saveError}
          </div>
        )}
        {state.loading ? (
          <div className="picker-loading">
            <p role="status">{s.findingApps}</p>
            <p className="hint">
              You can browse for an app or close this window while we look.
            </p>
            <div className="picker-skeleton" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i}>
                  <span />
                  <span />
                  <span />
                </div>
              ))}
            </div>
          </div>
        ) : (
          state.entries.map((entry) => {
            const checked = state.isSelected(entry);
            return (
              <label
                key={entry.id}
                className={`picker-row ${checked ? "is-selected" : ""}`}
              >
                <span className="small-icon">
                  {entry.icon ? (
                    <img src={entry.icon} alt="" />
                  ) : (
                    entry.name.slice(0, 1)
                  )}
                </span>
                <span className="picker-app-name" title={entry.name}>
                  {entry.name}
                </span>
                <input
                  aria-label={entry.name}
                  type="checkbox"
                  checked={checked}
                  disabled={state.saving}
                  onChange={() => state.toggle(entry)}
                />
              </label>
            );
          })
        )}
        {!state.loading && !state.error && state.entries.length === 0 && (
          <div className="picker-empty">
            <strong>{s.noResults}</strong>
            <p className="hint">{s.pickerEmptyHint}</p>
          </div>
        )}
      </div>
      <div className="picker-secondary">
        {!state.query.trim() &&
          (state.hiddenCount > 0 || state.showUtilities) && (
            <button
              type="button"
              className="text-button"
              onClick={() => state.setShowUtilities(!state.showUtilities)}
            >
              {state.showUtilities ? s.hideSystemTools : s.showSystemTools}
            </button>
          )}
        <button
          type="button"
          className="text-button picker-browse"
          disabled={state.saving || state.manualBusy}
          onClick={() => void state.manual()}
        >
          {state.manualBusy ? "Opening file picker..." : s.manualFile}
        </button>
      </div>
      <footer>
        <div className="picker-footer-info" role="status">
          <strong>
            {state.staged.length} {s.selected}
          </strong>
          <span>
            {state.saving
              ? "Saving your selection. You can close this window."
              : purpose === "launcher"
                ? "Extra apps appear on more wheel pages."
                : "Changes apply when you save."}
          </span>
        </div>
        <button type="button" onClick={close}>
          {state.saving ? s.close : s.cancel}
        </button>
        <button
          type="button"
          className="primary"
          disabled={state.saving || !state.changed}
          onClick={() => void save()}
        >
          {state.saving
            ? s.savingApps
            : purpose === "launcher" &&
                selected.length === 0 &&
                state.staged.length > 0
              ? `${s.addSelectedApps} (${state.staged.length})`
              : s.saveSelection}
        </button>
      </footer>
    </dialog>
  );
}
