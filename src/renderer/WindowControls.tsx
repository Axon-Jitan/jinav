// Exposes native settings-window commands without granting generic window access.
import { useEffect, useRef, useState } from "react";
import { strings as s } from "./strings";
const ignore = () => {};
export function WindowControls({
  onError = ignore,
}: {
  onError?: (message: string) => void;
}) {
  const [maximized, setMaximized] = useState(false);
  const revision = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const refresh = () => {
      const request = ++revision.current;
      void window.jinav
        .settingsWindow("state")
        .then((r) => {
          if (!mounted.current || request !== revision.current) return;
          if (r.ok) setMaximized(r.value.maximized);
          else onError(r.error);
        })
        .catch(() => {
          if (mounted.current && request === revision.current)
            onError(
              "Window controls are unavailable. Try opening Settings again from the tray.",
            );
        });
    };
    refresh();
    window.addEventListener("resize", refresh);
    return () => {
      mounted.current = false;
      window.removeEventListener("resize", refresh);
    };
  }, [onError]);
  const command = (value: "minimize" | "maximize" | "close") => {
    const request = ++revision.current;
    void window.jinav
      .settingsWindow(value)
      .then((r) => {
        if (!mounted.current || request !== revision.current) return;
        if (r.ok) {
          setMaximized(r.value.maximized);
          onError("");
        } else onError(r.error);
      })
      .catch(() => {
        if (mounted.current && request === revision.current)
          onError(
            "The window command could not finish. Use the tray to reopen Settings.",
          );
      });
  };
  return (
    <div className="window-controls">
      <button
        type="button"
        title={s.minimize}
        aria-label={s.minimize}
        onClick={() => command("minimize")}
      >
        <span aria-hidden="true" className="window-symbol minimize-symbol" />
      </button>
      <button
        type="button"
        title={maximized ? s.restoreWindow : s.maximize}
        aria-label={maximized ? s.restoreWindow : s.maximize}
        onClick={() => command("maximize")}
      >
        <span
          aria-hidden="true"
          className={`window-symbol ${maximized ? "restore-symbol" : "maximize-symbol"}`}
        />
      </button>
      <button
        type="button"
        className="window-close"
        title={s.close}
        aria-label={s.close}
        onClick={() => command("close")}
      >
        <span aria-hidden="true" className="window-symbol close-symbol" />
      </button>
    </div>
  );
}
