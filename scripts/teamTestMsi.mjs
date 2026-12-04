// Builds a launcher-only MSI without model provisioning or credentials.
import { fileURLToPath } from "node:url";
import { resolve, join } from "node:path";
import { mkdir, readFile, writeFile, copyFile, access } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { prepareWix } from "./prepareWix.mjs";
const root = fileURLToPath(new URL("../", import.meta.url)),
  privateRoot = resolve(root, "out/private-team"),
  releaseRoot = resolve(root, "out/release"),
  packageBase = privateRoot;
process.chdir(root);
const run = promisify(execFile);
// Allow an isolated build while a tester has the previous package open.
const packageFolder =
  process.argv
    .find((arg) => arg.startsWith("--package-folder="))
    ?.slice("--package-folder=".length) ?? "package";
if (!/^[a-zA-Z0-9-]+$/.test(packageFolder))
  throw Error("Invalid private package folder name");
const packageRoot = join(privateRoot, packageFolder);
const wix = await prepareWix(root);
const fromPackage = process.argv.includes("--from-package");
await mkdir(packageBase, { recursive: true });
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.JINAV_API_KEY;
try {
  if (!fromPackage) {
    await run(process.execPath, ["scripts/build.mjs"], {
      cwd: root,
      env,
      maxBuffer: 1024 * 1024,
    });
  } else {
    for (const name of ["managed-model.json", "team-test-credential.bin"]) {
      let exists = true;
      try {
        await access(join(packageRoot, "jinav-win32-x64/resources", name));
      } catch (error) {
        if (error.code === "ENOENT") exists = false;
        else throw error;
      }
      if (exists)
        throw Error(
          "Launcher-only packages must not contain model provisioning or credentials.",
        );
    }
  }
  delete process.env.JINAV_TEAM_TEST_DIR;
  process.env.JINAV_BUILD_MSI = "1";
  process.env.PATH = wix + ";" + process.env.PATH;
  const { api } = await import("@electron-forge/core");
  const results = await api.make({
    dir: root,
    platform: "win32",
    arch: "x64",
    outDir: packageRoot,
    overrideTargets: ["@electron-forge/maker-wix"],
    fromPackage,
  });
  const source = results
    .flatMap((r) => r.artifacts)
    .find((path) => path.endsWith(".msi"));
  if (!source) throw Error("MSI output missing");
  await run(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-File",
      join(root, "scripts/inspectUserMsi.ps1"),
      "-MsiPath",
      source,
    ],
    { env, timeout: 30000 },
  );
  const { version } = JSON.parse(await readFile("package.json", "utf8"));
  await mkdir(releaseRoot, { recursive: true });
  const target = join(releaseRoot, `jinav-${version}.msi`);
  await copyFile(source, target);
  await writeFile(
    target + ".sha256",
    createHash("sha256")
      .update(await readFile(target))
      .digest("hex") + "\n",
  );
  process.stdout.write(`Launcher MSI built: ${target}\n`);
} finally {
  delete process.env.JINAV_TEAM_TEST_DIR;
  delete process.env.JINAV_BUILD_MSI;
}
