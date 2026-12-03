// Positions readable radial captions outside icon targets, shared by preview and native overlay.
import type { Bounds } from "./menuBounds";
import { appDisplayName } from "./appDisplayName";
export const LABEL_PADDING = 148;
export interface WheelLabel {
  text: string;
  x: number;
  y: number;
  width: number;
  angle: number;
  align?: "left" | "right";
}
export function wheelLabels(
  entries: readonly { name: string; point: readonly [number, number] }[],
  size: number,
): WheelLabel[] {
  return entries.map(({ name, point }) => {
    // Keep compact, familiar Office names on the wheel; full accessible names remain on buttons.
    const text = appDisplayName(name.replace(/\.exe$/i, "")).replace(
      /^Microsoft (Word|Excel|PowerPoint|Outlook)$/,
      "$1",
    );
    const dx = point[0] - size / 2,
      dy = point[1] - size / 2;
    const length = Math.max(1, Math.hypot(dx, dy));
    const width = Math.min(128, Math.max(32, Array.from(text).length * 7 + 4));
    const offset = 30 + width / 2;
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (angle > 90) angle -= 180;
    if (angle < -90) angle += 180;
    return {
      text,
      x: point[0] + (dx / length) * offset,
      y: point[1] + (dy / length) * offset,
      width,
      angle,
      align: dx < 0 ? "right" : "left",
    };
  });
}
export function labelSurface(wheel: Bounds, area: Bounds): Bounds {
  const x = Math.max(area.x, wheel.x - LABEL_PADDING),
    y = Math.max(area.y, wheel.y - LABEL_PADDING);
  return {
    x,
    y,
    width:
      Math.min(area.x + area.width, wheel.x + wheel.width + LABEL_PADDING) - x,
    height:
      Math.min(area.y + area.height, wheel.y + wheel.height + LABEL_PADDING) -
      y,
  };
}
