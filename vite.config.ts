import { defineConfig } from "vite";

export default defineConfig({
  // Relative asset paths so the built index.html works when loaded from disk by the ToolBox.
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
