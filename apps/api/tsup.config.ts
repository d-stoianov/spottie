import { defineConfig } from "tsup";

// Bundle the workspace packages (TypeScript sources, incl. the generated Prisma
// client) into dist/index.js; third-party deps stay in node_modules.
export default defineConfig({
  entry: ["src/index.ts", "src/scripts/storage-cors.ts"],
  format: ["esm"],
  target: "node22",
  platform: "node",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  noExternal: [/^@spottie\//],
});
