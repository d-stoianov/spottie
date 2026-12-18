/**
 * Where the other parts of spottie live. In dev the API is same-origin (Vite proxies /api to :3300)
 * and the landing site runs on :5174. In production: api.spottie.co and spottie.co, set at build
 * time through VITE_API_URL and VITE_LANDING_URL.
 */
export const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
export const LANDING_URL = import.meta.env.VITE_LANDING_URL ?? (import.meta.env.DEV ? "http://localhost:5174" : "https://spottie.co");

/** Better Auth redirects from the API's origin, so callback URLs must be absolute (on this app). */
export const appUrl = (path: string) => new URL(path, window.location.origin).href;
