import { defineConfig } from "vitest/config";

// Separate from electron.vite.config.ts: tests run in plain Node, without the Electron build.
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    // Vitest's report details each failure; ours adds totals, pass rate and where each one broke.
    reporters: ["default", "./test/summary-reporter.ts"],
    includeTaskLocation: true,
    // Spies and env stubs from one test must not satisfy or leak into the next.
    restoreMocks: true,
    unstubEnvs: true,
  },
});
