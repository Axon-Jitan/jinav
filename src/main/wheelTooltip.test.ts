// In-memory window tests; no native windows or desktop input.
import { expect, it, vi, beforeEach } from "vitest";
const mocks = vi.hoisted(() => ({
  loading: false,
  ready: undefined as (() => void) | undefined,
  bounds: vi.fn(),
  send: vi.fn(),
  show: vi.fn(),
  hide: vi.fn(),
  ignoreMouse: vi.fn(),
}));
vi.mock("electron", () => ({
  BrowserWindow: class {
    webContents = {
      setWindowOpenHandler: vi.fn(),
      on: vi.fn(),
      isLoading: () => mocks.loading,
      once: (_event: string, fn: () => void) => {
        mocks.ready = fn;
      },
      send: mocks.send,
    };
    setIgnoreMouseEvents = mocks.ignoreMouse;
    loadFile = vi.fn();
    setBounds = mocks.bounds;
    showInactive = mocks.show;
    hide = mocks.hide;
  },
  screen: {
    getDisplayNearestPoint: () => ({
      workArea: { x: -1920, y: 0, width: 1920, height: 1040 },
    }),
  },
}));
import { WheelTooltip } from "./wheelTooltip";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.loading = false;
  mocks.ready = undefined;
});
it("places all labels in one noninteractive surface without taking focus", () => {
  const tooltip = new WheelTooltip();
  tooltip.showLabels([{ text: "SAP", x: 200, y: 90, angle: 0, width: 56 }], {
    x: -500,
    y: 200,
    width: 164,
    height: 164,
  });
  expect(mocks.ignoreMouse).toHaveBeenCalledWith(true);
  expect(mocks.bounds).toHaveBeenCalledWith({
    x: -648,
    y: 52,
    width: 460,
    height: 460,
  });
  expect(mocks.send).toHaveBeenCalledWith(
    "jinav:tooltipText",
    expect.objectContaining({
      labels: [expect.objectContaining({ text: "SAP", x: 348, y: 238 })],
    }),
  );
  expect(mocks.show).toHaveBeenCalledOnce();
});
it("does not reveal delayed labels after the launcher has been dismissed", () => {
  mocks.loading = true;
  const tooltip = new WheelTooltip();
  tooltip.showLabels([], { x: -500, y: 200, width: 164, height: 164 });
  tooltip.hide();
  mocks.ready?.();
  expect(mocks.show).not.toHaveBeenCalled();
  expect(mocks.send).not.toHaveBeenCalled();
});
