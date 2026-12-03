// Source mapping is deterministic; the native smoke below reads icon resources without UI input.
import { expect, it } from "vitest";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { windowsIconSources, windowsAppIcons } from "./appIcons";
it("prefers Windows app identity and shortcut artwork, preserving Unicode paths", () => {
  expect(
    windowsIconSources({
      id: "aumid:Package!App",
      name: "Store app",
      path: "C:\\Apps\\stub.exe",
    }),
  ).toEqual(["shell:AppsFolder\\Package!App", "C:\\Apps\\stub.exe"]);
  expect(
    windowsIconSources({
      id: "C:/Menu/Word ' test.lnk",
      name: "Word",
      path: "C:/Office/word.exe",
    }),
  ).toEqual(["C:/Menu/Word ' test.lnk", "C:/Office/word.exe"]);
  expect(
    windowsIconSources({
      id: "editor.exe",
      name: "Editor",
      path: "editor.exe",
    }),
  ).toEqual(["editor.exe"]);
});
it("does not start extraction for an empty or already-cancelled request", async () => {
  expect(await windowsAppIcons([])).toEqual([]);
  const controller = new AbortController();
  controller.abort();
  expect(() =>
    windowsAppIcons([{ id: "x", name: "X", path: "x.exe" }], controller.signal),
  ).toThrow();
});
it.skipIf(process.platform !== "win32")(
  "reads an actual Windows icon without opening a desktop app",
  async () => {
    const path = join(process.env.WINDIR ?? "C:\\Windows", "explorer.exe");
    const [entry] = await windowsAppIcons([
      { id: path, name: "Explorer", path },
    ]);
    expect(entry?.icon).toMatch(/^data:image\/png;base64,/);
    const bytes = Buffer.from(entry?.icon?.split(",")[1] ?? "", "base64");
    expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(bytes[25]).toBe(6); // RGBA rather than a flattened black background.
    const chunks: Buffer[] = [];
    for (let offset = 8; offset < bytes.length;) {
      const length = bytes.readUInt32BE(offset);
      if (bytes.toString("ascii", offset + 4, offset + 8) === "IDAT")
        chunks.push(bytes.subarray(offset + 8, offset + 8 + length));
      offset += length + 12;
    }
    // At pixel (0,0), PNG row predictors are zero for every filter type.
    expect(inflateSync(Buffer.concat(chunks))[4]).toBe(0);
  },
  40000,
);
