import { expect, it } from "vitest";
import { wheelLabels, LABEL_PADDING, labelSurface } from "./wheelLabels";
import { wheelLayout } from "./wheelLayout";
import { menuBounds } from "./menuBounds";
const apps = Array.from({ length: 6 }, (_, i) => ({
  id: `${i}`,
  path: `${i}`,
  name: `Application with a long name ${i}`,
}));
it("matches outward sketch directions and uses compact familiar app names", () => {
  const labels = wheelLabels(
    [
      { name: "WINWORD", point: [100, 40] },
      { name: "Microsoft Excel", point: [142, 58] },
      { name: "Paint", point: [160, 100] },
      { name: "SAP", point: [142, 142] },
      { name: "POWERPNT.EXE", point: [100, 160] },
      { name: "Microsoft Outlook", point: [40, 100] },
    ],
    200,
  );
  expect(labels.map((label) => label.text)).toEqual([
    "Word",
    "Excel",
    "Paint",
    "SAP",
    "PowerPoint",
    "Outlook",
  ]);
  expect(labels.map((label) => label.angle)).toEqual([-90, -45, 0, 45, 90, 0]);
  expect(labels.map((label) => label.align)).toEqual([
    "left",
    "left",
    "left",
    "left",
    "left",
    "right",
  ]);
});
it("extends labels outward without upside-down text or icon overlap", () => {
  const layout = wheelLayout(apps, true, 58);
  const labels = wheelLabels(
    layout.entries.map((e) => ({
      name: e.kind === "app" ? e.app.name : e.id,
      point: e.point,
    })),
    layout.size,
  );
  labels.forEach((label, index) => {
    const point = layout.entries[index]?.point;
    if (!point) throw Error("Missing icon");
    expect(label.angle).toBeGreaterThanOrEqual(-90);
    expect(label.angle).toBeLessThanOrEqual(90);
    expect(
      Math.hypot(label.x - point[0], label.y - point[1]) - label.width / 2,
    ).toBeCloseTo(30);
    expect(label.width).toBeLessThanOrEqual(128);
  });
});
it("keeps labels inside clamped envelopes on negative-coordinate and scaled-DIP displays", () => {
  for (const radius of [58, 60, 110])
    for (const area of [
      { x: -1920, y: -1080, width: 1920, height: 1040 },
      { x: 0, y: 0, width: 1280, height: 720 },
    ])
      for (const corner of [0, 1, 2, 3]) {
        const layout = wheelLayout(apps, true, radius);
        const envelope = menuBounds(
          {
            x: area.x + (corner % 2 ? area.width : 0),
            y: area.y + (corner > 1 ? area.height : 0),
          },
          area,
          layout.size + LABEL_PADDING * 2,
        );
        const wheel = {
          x: envelope.x + LABEL_PADDING,
          y: envelope.y + LABEL_PADDING,
          width: layout.size,
          height: layout.size,
        };
        const surface = labelSurface(wheel, area);
        for (const label of wheelLabels(
          layout.entries.map((e) => ({
            name: "Very long application caption",
            point: e.point,
          })),
          layout.size,
        )) {
          const angle = (label.angle * Math.PI) / 180;
          const halfWidth =
            (Math.abs(Math.cos(angle)) * label.width) / 2 +
            Math.abs(Math.sin(angle)) * 12;
          const halfHeight =
            (Math.abs(Math.sin(angle)) * label.width) / 2 +
            Math.abs(Math.cos(angle)) * 12;
          expect(wheel.x + label.x - halfWidth).toBeGreaterThanOrEqual(
            surface.x,
          );
          expect(wheel.x + label.x + halfWidth).toBeLessThanOrEqual(
            surface.x + surface.width,
          );
          expect(wheel.y + label.y - halfHeight).toBeGreaterThanOrEqual(
            surface.y,
          );
          expect(wheel.y + label.y + halfHeight).toBeLessThanOrEqual(
            surface.y + surface.height,
          );
        }
      }
});
