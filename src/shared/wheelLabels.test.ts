import { expect, it } from "vitest";
import {
  wheelLabels,
  LABEL_PADDING,
  labelSurface,
  wheelLabelBox,
  readableLabelTilt,
  wheelLabelsOverlap,
  wheelLabelIconDistance,
} from "./wheelLabels";
import { wheelGeometry } from "./wheelGeometry";
import { wheelLayout } from "./wheelLayout";
import { menuBounds } from "./menuBounds";
const apps = Array.from({ length: 6 }, (_, i) => ({
  id: `${i}`,
  path: `${i}`,
  name: `Application with a long name ${i}`,
}));
it("applies the selected tilt to top and bottom while preserving icon clearance", () => {
  const entries = [
    { name: "Top app", point: [100, 40] as const },
    { name: "Bottom app", point: [100, 160] as const },
  ];
  for (const tilt of [0, 20, 35, 60, 90]) {
    const labels = wheelLabels(entries, 200, {
      labelDirection: "custom",
      labelAngle: tilt,
    });
    expect(labels.map((label) => label.angle)).toEqual(
      tilt === 0 ? [0, 0] : [-tilt, tilt],
    );
    const top = labels[0],
      bottom = labels[1],
      topEntry = entries[0],
      bottomEntry = entries[1];
    if (!top || !bottom || !topEntry || !bottomEntry)
      throw Error("Missing caption");
    expect(wheelLabelIconDistance(top, topEntry.point)).toBeGreaterThanOrEqual(
      28 - 1e-8,
    );
    expect(
      wheelLabelIconDistance(bottom, bottomEntry.point),
    ).toBeGreaterThanOrEqual(28 - 1e-8);
  }
  expect(
    wheelLabels(entries, 200, {
      labelDirection: "horizontal",
      labelAngle: 60,
    }).map((label) => label.angle),
  ).toEqual([0, 0]);
});
it("keeps side labels anchored beside icons and interprets old signed angles as a readable tilt limit", () => {
  expect(readableLabelTilt(-90)).toBe(90);
  expect(readableLabelTilt(20)).toBe(20);
  expect(readableLabelTilt(NaN)).toBe(0);
  for (const point of [
    [160, 100],
    [40, 100],
  ] as const) {
    const [label] = wheelLabels([{ name: "Google Chrome", point }], 200, {
      labelDirection: "custom",
      labelAngle: 60,
    });
    if (!label) throw Error("Missing caption");
    const box = wheelLabelBox(label);
    expect(label.angle).toBe(0);
    expect(
      point[0] > 100 ? box.x - point[0] : point[0] - box.x - box.width,
    ).toBeCloseTo(28);
    expect(label.y).toBe(point[1]);
  }
  const entries = [
    { name: "Editor", point: [142, 58] as const },
    { name: "Browser", point: [142, 142] as const },
  ];
  const positive = wheelLabels(entries, 200, {
    labelDirection: "custom",
    labelAngle: 60,
  });
  expect(positive.map((l) => l.angle)).toEqual([-45, 45]);
  expect(
    wheelLabels(entries, 200, { labelDirection: "custom", labelAngle: -60 }),
  ).toEqual(positive);
});
it("checks rotated text rather than the empty corners of its screen bounds", () => {
  const a = { text: "Example", x: 0, y: 0, width: 100, angle: 45 };
  const b = { ...a, x: -30 / Math.SQRT2, y: 30 / Math.SQRT2 };
  expect(wheelLabelsOverlap(a, a)).toBe(true);
  expect(wheelLabelsOverlap(a, b)).toBe(false);
  expect(
    wheelLabelsOverlap(a, { ...b, x: -15 / Math.SQRT2, y: 15 / Math.SQRT2 }),
  ).toBe(true);
  expect(wheelLabelIconDistance(a, [0, 0])).toBe(0);
  expect(
    wheelLabelIconDistance(a, [78 / Math.SQRT2, 78 / Math.SQRT2]),
  ).toBeCloseTo(28);
});
it("keeps horizontal/custom captions separate and within the bounded surface at all supported angles", () => {
  for (const radius of [58, 60, 110])
    for (let count = 1; count <= 8; count++) {
      const geometry = wheelGeometry(radius, count);
      const entries = geometry.positions.map((point) => ({
        point,
        name: "A deliberately long application caption",
      }));
      for (const labelDirection of ["radial", "horizontal", "custom"] as const)
        for (let labelAngle = -90; labelAngle <= 90; labelAngle += 5) {
          const labels = wheelLabels(entries, geometry.size, {
            labelDirection,
            labelAngle,
          });
          const boxes = labels.map(wheelLabelBox);
          for (const [index, box] of boxes.entries()) {
            expect(box.x).toBeGreaterThanOrEqual(-LABEL_PADDING);
            expect(box.y).toBeGreaterThanOrEqual(-LABEL_PADDING);
            expect(box.x + box.width).toBeLessThanOrEqual(
              geometry.size + LABEL_PADDING,
            );
            expect(box.y + box.height).toBeLessThanOrEqual(
              geometry.size + LABEL_PADDING,
            );
            const label = labels[index];
            const point = entries[index]?.point;
            if (!label || !point) throw Error("Missing caption or icon");
            const radians = (label.angle * Math.PI) / 180;
            expect(
              (label.x - point[0]) * Math.sin(radians) -
                (label.y - point[1]) * Math.cos(radians),
            ).toBeCloseTo(0, 6);
            expect(
              Math.hypot(label.x - point[0], label.y - point[1]) -
                label.width / 2,
            ).toBeGreaterThanOrEqual(28 - 1e-7);
            for (const other of labels.slice(index + 1))
              expect(wheelLabelsOverlap(label, other)).toBe(false);
            for (const icon of entries)
              expect(
                wheelLabelIconDistance(label, icon.point),
              ).toBeGreaterThanOrEqual(24 - 1e-7);
          }
        }
    }
});
it("tilts every direction, including top/bottom, and uses compact familiar app names", () => {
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
  expect(labels.map((label) => label.angle)).toEqual([-90, -35, 0, 35, 90, 0]);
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
    expect(wheelLabelIconDistance(label, point)).toBeGreaterThanOrEqual(
      28 - 1e-7,
    );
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
