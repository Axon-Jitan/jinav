import { expect, it } from "vitest";
import {
  sameApplication,
  includeApp,
  toggleAppSelection,
  toggleVisibleApps,
} from "./appSelection";
const legacy = {
  id: "C:/Office/WINWORD.EXE",
  name: "WINWORD",
  path: "C:/Office/WINWORD.EXE",
};
const shortcut = {
  id: "C:/Menu/Word.lnk",
  name: "Word",
  path: "c:\\office\\winword.exe",
};
const sap = { id: "SAP.lnk", name: "SAP", path: "C:/SAP/sap.exe" };
it("keeps a legacy selection checked under its shortcut and never pins it twice", () => {
  expect(sameApplication(legacy, shortcut)).toBe(true);
  expect(includeApp([sap, legacy], shortcut)).toEqual([sap, legacy]);
  expect(toggleAppSelection([sap, legacy], shortcut)).toEqual([sap]);
  expect(legacy.id).toBe("C:/Office/WINWORD.EXE");
});
it("keeps distinct Store activities and case-sensitive non-Windows paths separate", () => {
  expect(
    sameApplication(
      { ...legacy, id: "aumid:pkg!A" },
      { ...legacy, id: "aumid:pkg!B" },
    ),
  ).toBe(false);
  expect(
    sameApplication(
      { ...legacy, id: "a", path: "/Apps/Editor.app" },
      { ...legacy, id: "b", path: "/apps/editor.app" },
    ),
  ).toBe(false);
});
it("bulk selection preserves pin order and does not duplicate visible aliases", () => {
  expect(toggleVisibleApps([sap, legacy], [shortcut])).toEqual([sap]);
  expect(toggleVisibleApps([sap], [legacy, shortcut])).toEqual([sap, legacy]);
  expect(toggleVisibleApps([sap], [])).toEqual([sap]);
});
