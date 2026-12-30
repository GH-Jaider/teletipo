/// <reference types="vitest/config" />
import { fileURLToPath } from "node:url";
// defineConfig re-exported with the `test` block added to its types: one
// config file, typed for both tools, without a separate vitest.config.ts.
import { defineConfig } from "vitest/config";

// The package root -- where the tests live -- is not the same directory as
// the thing vite serves. Vitest inherits vite's root otherwise, and would go
// looking for tests inside demo/.
const projectRoot = fileURLToPath(new URL(".", import.meta.url));

// The package is a library; the demo page is the thing that gets built and
// served. Pointing `root` at demo/ keeps index.html at the project root of
// the dev server without dragging the library sources into the build.
export default defineConfig({
  root: "demo",

  // The demo is documentation, not the artifact: it builds to its own
  // directory so `dist/` stays free for whatever packaging ends up there.
  // emptyOutDir clears ../dist-demo despite it sitting outside root, which
  // Vite refuses to do on its own.
  build: {
    outDir: "../dist-demo",
    emptyOutDir: true,
    rollupOptions: {
      input: [
        fileURLToPath(new URL("demo/index.html", import.meta.url)),
        fileURLToPath(new URL("demo/kitchen.html", import.meta.url)),
      ],
    },
  },

  // Vitest reads this block straight out of the shared config -- no second
  // config file, no drift between what vitest runs and what vite serves.
  // happy-dom because every module here touches document or localStorage.
  test: {
    root: projectRoot,
    include: ["test/**/*.test.ts"],
    environment: "happy-dom",
  },
});

