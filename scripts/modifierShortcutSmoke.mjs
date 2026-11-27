// Verifies modifier-only configuration in an isolated profile, with optional native key delivery.
import { _electron, expect } from "@playwright/test";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { prepareRuntime } from "./prepareRuntime.mjs";
const report = (message) => process.stdout.write(message + "\n");
const native = process.argv.includes("--native-check");
if (native && !process.stdin.isTTY)
  throw Error("Native check requires an interactive TTY");
const packaged = process.argv.includes("--team-package");
const profile = await mkdtemp(join(tmpdir(), "jinav-modifier-"));
const environment = { ...process.env };
delete environment.ELECTRON_RUN_AS_NODE;
delete environment.JINAV_API_KEY;
const evidence = {
  kind: "real-modifier-shortcut",
  packaged,
  nativeKeyDelivery: false,
  result: "failed",
  checks: [],
};
let desktop;
try {
  desktop = await _electron.launch({
    executablePath: packaged
      ? resolve("out/private-team/package/jinav-win32-x64/jinav.exe")
      : await prepareRuntime(),
    args: [
      ...(packaged ? [] : [resolve(".")]),
      "--settings",
      `--user-data-dir=${profile}`,
    ],
    env: environment,
  });
  await desktop.firstWindow();
  await expect
    .poll(
      () => desktop.windows().some((p) => p.url().includes("view=settings")),
      { timeout: 20000 },
    )
    .toBe(true);
  const settings = desktop
    .windows()
    .find((p) => p.url().includes("view=settings"));
  await settings.waitForFunction(() => !!window.jinav);
  await expect
    .poll(
      async () => {
        const b = await settings.evaluate(() => window.jinav.bootstrap());
        return b.ok && b.value.inputMonitoring;
      },
      { timeout: 25000 },
    )
    .toBe(true);
  const initial = await settings.evaluate(() => window.jinav.bootstrap());
  expect(initial.value.config.shortcut).toBe("Ctrl+Alt+Shift");
  expect(initial.value.config.aiEnabled).toBe(false);
  await desktop.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => w.webContents.getURL().includes("view=settings"))
      .setTitle("jinav modifier shortcut test"),
  );
  await settings
    .getByRole("navigation")
    .getByRole("button", { name: "General", exact: true })
    .click();
  const change = () =>
    settings.getByRole("button", { name: "Change", exact: true }).click();
  const input = () =>
    settings.getByRole("textbox", {
      name: "Press your new shortcut",
      exact: true,
    });
  await change();
  await settings
    .getByRole("button", { name: "Type instead", exact: true })
    .click();
  await input().fill("CTRL+SHIFT+ALT");
  await settings.getByRole("button", { name: "Confirm", exact: true }).click();
  expect(
    (await settings.evaluate(() => window.jinav.bootstrap())).value.config
      .shortcut,
  ).toBe("Ctrl+Alt+Shift");
  evidence.checks.push(
    "fresh Windows profile defaults to the modifier-only chord; manual aliases save with AI disabled",
  );
  if (native) {
    const standard = await settings.evaluate(async () => {
      const b = await window.jinav.bootstrap();
      return window.jinav.saveConfig({
        ...b.value.config,
        shortcut: "Ctrl+Alt+Shift+F12",
      });
    });
    if (!standard.ok) throw Error(standard.error);
    await settings.evaluate(() => window.jinav.settings("general"));
    await expect(
      settings.getByRole("heading", { name: "General", exact: true }),
    ).toBeVisible();
    await change();
    report(
      "NATIVE_CAPTURE_READY: deliver Control+Alt+Shift in jinav modifier shortcut test.",
    );
    await expect(
      settings.getByRole("button", { name: "Record keys", exact: true }),
    ).toBeVisible({ timeout: 120000 });
    await expect(input()).toHaveValue("Ctrl+Alt+Shift");
    await settings
      .getByRole("button", { name: "Confirm", exact: true })
      .click();
    report("NATIVE_MENU_READY: deliver the chord again to open the launcher.");
    const visible = () =>
      desktop.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().some(
          (w) => !w.webContents.getURL().includes("view=") && w.isVisible(),
        ),
      );
    await expect.poll(visible, { timeout: 120000 }).toBe(true);
    report(
      "NATIVE_MENU_SHOWN: deliver the chord once more to close the launcher.",
    );
    await expect.poll(visible, { timeout: 120000 }).toBe(false);
    report(
      "NATIVE_MIXED_READY: deliver Control+Alt+Shift+F12, then send a line to continue.",
    );
    await new Promise((resolve) => process.stdin.once("data", resolve));
    process.stdin.pause();
    expect(await visible()).toBe(false);
    evidence.nativeKeyDelivery = true;
    evidence.checks.push(
      "native modifier-only input records without a regular key, toggles the menu open/closed, and a mixed F12 chord does not trigger the launcher",
    );
  }
  evidence.result = "passed";
} finally {
  if (desktop) await desktop.close();
  await mkdir("evidence", { recursive: true });
  await writeFile(
    `evidence/modifier-shortcut-${packaged ? "packaged" : "source"}${native ? "-native" : ""}.json`,
    JSON.stringify(evidence, null, 2),
  );
  if (!profile.startsWith(join(tmpdir(), "jinav-modifier-")))
    throw Error("Unexpected test profile");
  await rm(profile, { recursive: true, force: true });
}
report(JSON.stringify(evidence));
