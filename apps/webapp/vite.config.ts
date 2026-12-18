import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    // Dev: http://app.spottie.localhost:7101 (*.localhost needs no hosts file and counts as a secure
    // context, so the selfie camera works). Fixed port: the landing site links here; fail rather than move.
    port: 7101,
    strictPort: true,
    allowedHosts: [".spottie.localhost", "localhost"],
    // Same-origin in dev too, so auth cookies just work. The API itself is api.spottie.localhost:7102.
    proxy: { "/api": { target: "http://localhost:7102", changeOrigin: false } },
  },
});
