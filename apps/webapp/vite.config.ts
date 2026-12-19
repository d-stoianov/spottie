import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    // Dev: http://localhost:7101. Plain localhost (no custom names): Google sign-in only accepts http
    // redirects on localhost. Fixed port: the landing site links here; fail rather than move.
    port: 7101,
    strictPort: true,
    // Same-origin in dev too, so auth cookies just work. The API itself is localhost:7102.
    proxy: { "/api": { target: "http://localhost:7102", changeOrigin: false } },
  },
});
