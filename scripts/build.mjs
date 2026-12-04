// Compiles desktop entry points; does not start the application.
import { build } from "esbuild";
import { rm } from "node:fs/promises";
import { build as viteBuild } from "vite";
await build({
  entryPoints: ["src/main/main.ts", "src/preload/preload.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  outbase: "src",
  outdir: "dist",
  external: ["electron"],
  sourcemap: true,
});
await viteBuild();

// Do not retain a stale task-worker bundle from earlier assistant builds.
await rm("dist/tasks/worker.js", { force: true });
await rm("dist/tasks/worker.js.map", { force: true });
