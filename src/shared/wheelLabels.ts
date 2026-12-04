// Positions readable radial captions outside icon targets, shared by preview and native overlay.
import type { Config } from "./config";
import type { Bounds } from "./menuBounds";
import { appDisplayName } from "./appDisplayName";
export const LABEL_PADDING = 148;
export const MAX_LABEL_TILT = 90;
export function readableLabelTilt(value: number) {
  return Math.min(MAX_LABEL_TILT, Math.abs(Number.isFinite(value) ? value : 0));
}
export interface WheelLabel {
  text: string;
  x: number;
  y: number;
  width: number;
  angle: number;
  align?: "left" | "right" | "center";
}
export function wheelLabelBox(label: WheelLabel) {
  const angle = (label.angle * Math.PI) / 180;
  const width =
    Math.abs(Math.cos(angle)) * label.width + Math.abs(Math.sin(angle)) * 24;
  const height =
    Math.abs(Math.sin(angle)) * label.width + Math.abs(Math.cos(angle)) * 24;
  return { x: label.x - width / 2, y: label.y - height / 2, width, height };
}
function labelAxes(label: WheelLabel) {
  const radians = (label.angle * Math.PI) / 180;
  const along = [Math.cos(radians), Math.sin(radians)] as const;
  return [along, [-along[1], along[0]] as const] as const;
}
/** Distance from an icon centre to the actual rotated caption rectangle. */
export function wheelLabelIconDistance(
  label: WheelLabel,
  point: readonly [number, number],
) {
  const [along, across] = labelAxes(label);
  const dx = point[0] - label.x,
    dy = point[1] - label.y;
  return Math.hypot(
    Math.max(0, Math.abs(dx * along[0] + dy * along[1]) - label.width / 2),
    Math.max(0, Math.abs(dx * across[0] + dy * across[1]) - 12),
  );
}
/** Separating-axis test avoids treating empty corners of tilted boxes as text. */
export function wheelLabelsOverlap(a: WheelLabel, b: WheelLabel, gap = 0) {
  const [au, av] = labelAxes(a),
    [bu, bv] = labelAxes(b);
  const dot = (p: readonly [number, number], q: readonly [number, number]) =>
    p[0] * q[0] + p[1] * q[1];
  const delta = [b.x - a.x, b.y - a.y] as const;
  return ![au, av, bu, bv].some(
    (axis) =>
      Math.abs(dot(delta, axis)) >=
      (a.width / 2) * Math.abs(dot(au, axis)) +
        12 * Math.abs(dot(av, axis)) +
        (b.width / 2) * Math.abs(dot(bu, axis)) +
        12 * Math.abs(dot(bv, axis)) +
        gap,
  );
}
export function wheelLabels(
  entries: readonly { name: string; point: readonly [number, number] }[],
  size: number,
  preferences: Pick<Config, "labelDirection" | "labelAngle"> = {
    labelDirection: "radial",
    labelAngle: 0,
  },
): WheelLabel[] {
  const mode = preferences.labelDirection;
  const arrange = (maximumWidth: number): WheelLabel[] | undefined => {
    const placed: WheelLabel[] = [];
    for (const { name, point } of entries) {
      const text = appDisplayName(name.replace(/\.exe$/i, "")).replace(
        /^Microsoft (Word|Excel|PowerPoint|Outlook)$/,
        "$1",
      );
      const dx = point[0] - size / 2,
        dy = point[1] - size / 2;
      const length = Math.hypot(dx, dy),
        ux = length > 0 ? dx / length : 0,
        uy = length > 0 ? dy / length : -1;
      const width = Math.min(
        maximumWidth,
        Math.max(32, Array.from(text).length * 7 + 4),
      );
      const pole = Math.abs(ux) < 0.3;
      let bearing = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (bearing > 90) bearing -= 180;
      if (bearing < -90) bearing += 180;
      const limit =
        mode === "horizontal"
          ? 0
          : mode === "custom"
            ? readableLabelTilt(preferences.labelAngle)
            : 35;
      const angle =
        limit === 0
          ? 0
          : pole
            ? Math.sign(uy) * (mode === "radial" ? 90 : limit)
            : Math.max(-limit, Math.min(limit, bearing));
      const radians = (angle * Math.PI) / 180;
      const direction =
        ux * Math.cos(radians) + uy * Math.sin(radians) < -0.00001 ? -1 : 1;
      const tx = direction * Math.cos(radians),
        ty = direction * Math.sin(radians);
      // The text's centreline passes through its icon centre at every angle.
      // Anchor the nearest text end 6px outside the circular 44px icon target.
      const label: WheelLabel = {
        text,
        width,
        angle,
        x: point[0] + tx * (28 + width / 2),
        y: point[1] + ty * (28 + width / 2),
        align: direction < 0 ? "right" : "left",
      };
      let fit = false;
      for (let shift = 0; shift <= 96; shift += 4) {
        const box = wheelLabelBox(label);
        if (
          box.x < -LABEL_PADDING + 4 ||
          box.y < -LABEL_PADDING + 4 ||
          box.x + box.width > size + LABEL_PADDING - 4 ||
          box.y + box.height > size + LABEL_PADDING - 4
        )
          break;
        const overlaps = placed.some((other) =>
          wheelLabelsOverlap(label, other, 6),
        );
        const coversIcon = entries.some(
          ({ point: icon }) => wheelLabelIconDistance(label, icon) < 24 - 1e-8,
        );
        if (!overlaps && !coversIcon) {
          fit = true;
          break;
        }
        label.x += tx * 4;
        label.y += ty * 4;
      }
      if (!fit) return undefined;
      placed.push(label);
    }
    return placed;
  };
  for (const maximum of [128, 112, 96, 80, 64, 48, 32]) {
    const labels = arrange(maximum);
    if (labels) return labels;
  }
  throw Error(
    "Label arrangement could not fit inside the bounded caption surface",
  );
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
