import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// spottie.co. Static marketing site; no API calls. The app is apps/webapp (app.spottie.co).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Dev: http://spottie.localhost:7100
  server: { port: 7100, strictPort: true, allowedHosts: [".spottie.localhost", "spottie.localhost", "localhost"] },
  preview: { port: 7100, allowedHosts: ["spottie.localhost", "localhost"] },
});
