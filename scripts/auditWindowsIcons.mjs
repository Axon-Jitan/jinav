// Read-only installed-app audit. Window inspection, input, launch and focus are disabled.
import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
if (process.platform !== "win32") throw Error("This audit requires Windows.");
const directory = resolve("out/private-team/icon-audit");
await mkdir(directory, { recursive: true });
async function performAudit() {
  const { writeFile, mkdir } = await import("node:fs/promises");
  const { join, resolve } = await import("node:path");
  const { createHash } = await import("node:crypto");
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const directory = resolve("out/private-team/icon-audit");
  const fixture = join(directory, "generic-icon-fixture.exe");
  const link = join(directory, "generic-icon-fixture.lnk");
  await writeFile(fixture, "Icon resource fixture only; never executed.");
  const encoded = Buffer.from(JSON.stringify({ fixture, link })).toString(
    "base64",
  );
  const script = `$p=([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encoded}'))|ConvertFrom-Json);$ws=New-Object -ComObject WScript.Shell;$s=$ws.CreateShortcut($p.link);$s.TargetPath=$p.fixture;$s.Save()`;
  await promisify(execFile)(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-EncodedCommand",
      Buffer.from(script, "utf16le").toString("base64"),
    ],
    { windowsHide: true, timeout: 15000 },
  );
  const generic = await windowsAppIcons([
    { id: fixture, path: fixture, name: "Generic executable fixture" },
    { id: link, path: fixture, name: "Generic shortcut fixture" },
  ]);
  const hash = (icon) =>
    icon
      ? createHash("sha256")
          .update(Buffer.from(icon.split(",")[1] ?? "", "base64"))
          .digest("hex")
      : undefined;
  const genericHashes = new Set(
    generic.map((e) => hash(e.icon)).filter(Boolean),
  );
  const adapter = windowsAdapter();
  const raw = await adapter.discover();
  const catalogue = new AppCatalogue({ ...adapter, discover: async () => raw });
  const entries = await catalogue.discover();
  const installed = new Set(entries.map((e) => e.id));
  let aliasesChecked = 0;
  const failures = [];
  for (const entry of raw) {
    const expected = catalogue.normalizeApps([entry])[0];
    if (!expected || !installed.has(expected.id)) continue;
    const history = [{ id: entry.id, launches: [1000], activated: 1000 }];
    const source = wheelSource(
      // Pin the identity under audit: automatic recent mode deliberately omits
      // system utilities, which is ranking policy rather than an icon failure.
      { config: { ...defaultConfig, appSource: "pinned-recent", apps: [entry] } },
      catalogue,
      { entries: history },
      adapter,
    );
    const result = await source();
    aliasesChecked++;
    if (
      result.length !== 1 ||
      result[0]?.id !== expected.id ||
      result[0]?.icon !== expected.icon
    )
      failures.push({
        name: entry.name,
        reason: "recent-icon-or-identity-mismatch",
      });
  }
  await mkdir(join(directory, "icons"), { recursive: true });
  const results = [];
  for (const [index, entry] of entries.entries()) {
    const bytes = Buffer.from(entry.icon?.split(",")[1] ?? "", "base64");
    const png = bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
    const iconHash = hash(entry.icon);
    const status = !png
      ? "native-icon-unavailable"
      : genericHashes.has(iconHash)
        ? "generic-windows-fallback"
        : "icon-extracted";
    if (png) await writeFile(join(directory, "icons", `${index}.png`), bytes);
    results.push({
      name: entry.name,
      id: entry.id,
      status,
      sha256: iconHash,
      iconFile: png ? `icons/${index}.png` : undefined,
    });
  }
  const common =
    /^(Word|Excel|PowerPoint|Outlook|Access|Notepad|Paint|Microsoft Edge|Google Chrome|Visual Studio Code|Code|File Explorer|Teams|Microsoft Teams|SAP.*)$/i;
  const summary = {
    recordedAtUTC: new Date().toISOString(),
    desktopInput: false,
    applicationsLaunched: false,
    rawIdentities: raw.length,
    installedApps: entries.length,
    aliasesChecked,
    iconsExtracted: results.filter(
      (e) => e.status !== "native-icon-unavailable",
    ).length,
    genericReferenceIcons: genericHashes.size,
    genericFallbacks: genericHashes.size
      ? results.filter((e) => e.status === "generic-windows-fallback").length
      : null,
    unavailableNativeIcons: results.filter(
      (e) => e.status === "native-icon-unavailable",
    ).length,
    recentSourceFailures: failures.length,
    commonApps: results
      .filter((e) => common.test(e.name))
      .map(({ name, status }) => ({ name, status })),
  };
  await writeFile(
    join(directory, "report.json"),
    JSON.stringify({ summary, failures, results }, null, 2) + "\n",
  );
  console.log(JSON.stringify(summary));
  adapter.dispose?.();
  if (failures.length) process.exitCode = 1;
}
const code = `import {AppCatalogue} from './src/main/appCatalogue';
import {windowsAdapter} from './src/platform/windows/windowsAdapter';
import {windowsAppIcons} from './src/platform/windows/appIcons';
import {wheelSource} from './src/main/wheelSource';
import {defaultConfig} from './src/shared/config';
await (${performAudit.toString()})();`;
const file = resolve(directory, "audit.mjs");
await build({
  stdin: { contents: code, resolveDir: process.cwd(), loader: "js" },
  outfile: file,
  bundle: true,
  platform: "node",
  format: "esm",
  plugins: [
    {
      name: "disable-desktop-control",
      setup(build) {
        build.onResolve({ filter: /^electron$/ }, () => ({
          path: "electron",
          namespace: "audit-stub",
        }));
        build.onResolve({ filter: /\/windowService$/ }, () => ({
          path: "windows",
          namespace: "audit-stub",
        }));
        build.onLoad({ filter: /.*/, namespace: "audit-stub" }, ({ path }) => ({
          contents:
            path === "electron"
              ? "export const app={getFileIcon:async()=>{throw Error('Electron fallback disabled')}};export const shell={openPath:async()=>{throw Error('Launching is disabled')}};"
              : "export class WindowService {prepare(){} dispose(){} windows(){throw Error('Window inspection disabled')} foreground(){throw Error('Window inspection disabled')} focus(){throw Error('Focus disabled')}}",
          loader: "js",
        }));
      },
    },
  ],
});
await import(pathToFileURL(file).href);
