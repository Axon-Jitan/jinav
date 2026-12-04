// Renders a populated compact wheel; explicit activation is required.
import { useEffect, useRef, useState } from "react";
import type { AppEntry, Config } from "../shared/config";
import { wheelLayout } from "../shared/wheelLayout";
import { strings as s } from "./strings";
import gear from "./assets/settings.svg";
import { BrandLogo } from "./BrandLogo";
import { wheelPages } from "../shared/wheelPages";
import { PreviewLabel } from "./PreviewLabel";
import { wheelLabels, wheelLabelBox } from "../shared/wheelLabels";
import { WheelLabels } from "./WheelLabels";
export function RadialMenu({
  config,
  apps = config.apps,
  launch,
  ask,
  preview = false,
  radius = config.menuRadius,
}: {
  config: Config;
  apps?: readonly AppEntry[];
  launch: (id: string) => void;
  ask: () => void;
  preview?: boolean;
  radius?: number;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string>();
  const [page, setPage] = useState(0);
  const paging = wheelPages(apps, page);
  const lastPageMove = useRef(-Infinity);
  const changePage = (direction: number) => {
    setActive(undefined);
    setPage((paging.page + direction + paging.count) % paging.count);
    if (!preview) root.current?.focus();
  };
  const geometry = wheelLayout(paging.apps, false, radius);
  const entries = geometry.entries.map((entry) => ({
    ...entry,
    name:
      entry.kind === "app"
        ? entry.app.name
        : entry.kind === "ask"
          ? s.ask
          : s.settings,
    icon:
      entry.kind === "app"
        ? entry.app.icon
        : entry.kind === "settings"
          ? gear
          : undefined,
  }));
  const captions =
    preview && config.appNames === "always"
      ? wheelLabels(entries, geometry.size, config)
      : [];
  const captionBoxes = captions.map(wheelLabelBox);
  const previewWidth = Math.max(
    geometry.size,
    ...captionBoxes.map(
      (box) =>
        2 *
        Math.max(
          geometry.size / 2 - box.x,
          box.x + box.width - geometry.size / 2,
        ),
    ),
  );
  const previewHeight = Math.max(
    geometry.size,
    ...captionBoxes.map(
      (box) =>
        2 *
        Math.max(
          geometry.size / 2 - box.y,
          box.y + box.height - geometry.size / 2,
        ),
    ),
  );
  const [previewScale, setPreviewScale] = useState(1);
  const tooltipId = config.appNames === "hover" ? active : undefined;
  useEffect(() => {
    if (!preview || config.appNames !== "always") return;
    const card = root.current?.parentElement;
    if (!card) return;
    const measure = () =>
      setPreviewScale(
        Math.min(1, Math.max(0.25, (card.clientWidth - 48) / previewWidth)),
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    return () => observer.disconnect();
  }, [preview, config.appNames, previewWidth]);
  useEffect(() => {
    if (!preview) void window.jinav.tooltip(tooltipId ?? null, paging.page);
  }, [tooltipId, preview, config.appNames, paging.page]);
  useEffect(() => {
    if (!preview) root.current?.focus();
  }, [preview]);
  const navigate = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.repeat) {
      event.preventDefault();
      return;
    }
    if (event.key === "PageDown" || event.key === "PageUp") {
      event.preventDefault();
      changePage(event.key === "PageDown" ? 1 : -1);
      return;
    }
    if (preview) return;
    const forward =
      event.key === "Tab"
        ? !event.shiftKey
        : ["ArrowRight", "ArrowDown"].includes(event.key);
    if (
      ![
        "ArrowRight",
        "ArrowDown",
        "ArrowLeft",
        "ArrowUp",
        "Tab",
        "Home",
        "End",
      ].includes(event.key)
    )
      return;
    event.preventDefault();
    if (event.repeat) return;
    const buttons = Array.from(
      root.current?.querySelectorAll<HTMLButtonElement>(
        "button.slot,button.wheel-page",
      ) ?? [],
    );
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? buttons.length - 1
          : index < 0
            ? forward
              ? 0
              : buttons.length - 1
            : (index + (forward ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next]?.focus();
  };
  return (
    <div
      ref={root}
      className={`radial icons-${config.iconSize} background-${config.menuBackground} ${preview ? "preview-wheel" : ""}`}
      style={{
        width: geometry.size,
        height: geometry.size,
        ...(preview && config.appNames === "always"
          ? {
              transform: `scale(${previewScale})`,
              marginTop: Math.max(
                16,
                (previewHeight * previewScale - geometry.size) / 2 + 16,
              ),
              marginBottom: Math.max(
                16,
                (previewHeight * previewScale - geometry.size) / 2 + 16,
              ),
            }
          : {}),
      }}
      onKeyDown={navigate}
      onWheel={(event) => {
        if (
          !preview &&
          paging.count > 1 &&
          Math.abs(event.deltaY) > 10 &&
          performance.now() - lastPageMove.current > 250
        ) {
          lastPageMove.current = performance.now();
          changePage(event.deltaY > 0 ? 1 : -1);
        }
      }}
      role="group"
      aria-label={
        preview
          ? `${s.preview}: ${paging.apps.map((e) => e.name).join(", ")}, ${s.settings}`
          : s.name
      }
      tabIndex={-1}
    >
      {entries.map((entry) => {
        const point = entry.point;
        return (
          <button
            key={`${entry.kind}:${entry.id}`}
            className={`slot ${entry.kind === "ask" ? "ask-slot" : ""}`}
            style={{ left: point[0], top: point[1] }}
            aria-label={entry.name}
            tabIndex={preview ? -1 : 0}
            onMouseEnter={() => setActive(entry.id)}
            onMouseLeave={() => setActive(undefined)}
            onFocus={() => setActive(entry.id)}
            onBlur={() => setActive(undefined)}
            onClick={() => {
              if (preview) return;
              if (entry.kind === "ask") ask();
              else if (entry.kind === "settings") void window.jinav.settings();
              else launch(entry.id);
            }}
          >
            {entry.kind === "ask" ? (
              <BrandLogo />
            ) : entry.icon ? (
              <img
                src={entry.icon}
                alt=""
                className={entry.kind === "settings" ? "gear" : ""}
              />
            ) : (
              <span className="app-fallback" aria-hidden="true">
                {entry.name.slice(0, 1)}
              </span>
            )}
          </button>
        );
      })}
      {preview &&
        config.appNames === "hover" &&
        entries
          .filter((entry) => entry.id === active)
          .map((entry) => {
            const point = entry.point;
            return point ? (
              <PreviewLabel
                key={entry.id}
                text={entry.name}
                point={point}
                size={geometry.size}
                position={config.labelPosition}
              />
            ) : null;
          })}
      {preview && config.appNames === "always" && (
        <WheelLabels labels={captions} />
      )}
      {paging.count > 1 && (
        <button
          className="wheel-page"
          aria-label={`${s.nextApps} (${paging.page + 1}/${paging.count})`}
          title={s.wheelPagesHint}
          onMouseEnter={() => setActive(undefined)}
          onFocus={() => setActive(undefined)}
          onClick={() => changePage(1)}
        >
          <span>
            {paging.page + 1}/{paging.count}
          </span>
          <span aria-hidden="true">›</span>
        </button>
      )}
      {!apps.length && (
        <span className="wheel-empty">
          {config.appSource === "running" ? s.noRunning : s.add}
        </span>
      )}
    </div>
  );
}
