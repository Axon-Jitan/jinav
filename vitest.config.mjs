// Runs deterministic tests from the workspace rather than the renderer's Vite root.
import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "node",
    testTimeout: 10000,
  },
});
