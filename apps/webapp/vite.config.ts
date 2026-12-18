import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    // Fixed port: the landing site (apps/landing) links here in dev; fail rather than move.
    port: 5173,
    strictPort: true,
    // Same-origin in dev too, so auth cookies just work.
    proxy: { "/api": { target: "http://localhost:3300", changeOrigin: false } },
  },
});
