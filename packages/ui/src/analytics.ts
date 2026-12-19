// PostHog product analytics and session recordings, production only.
// The key is a build-time variable (VITE_POSTHOG_KEY) set only on the Railway services,
// so local dev and docker compose builds never load PostHog.
import posthog from "posthog-js";

const KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const HOST = (import.meta.env.VITE_POSTHOG_HOST as string | undefined) ?? "https://eu.i.posthog.com";
const enabled = import.meta.env.PROD && !!KEY;

/** Call once at startup. `app` tags every event, so landing and webapp can be split in PostHog. */
export function initAnalytics(app: "landing" | "webapp") {
  if (!enabled) return;
  posthog.init(KEY!, {
    api_host: HOST,
    defaults: "2026-08-30", // pageviews on SPA history changes, pageleave, autocapture
    person_profiles: "identified_only",
    // spottie.co and app.spottie.co share one anonymous id, so a visit carries over into sign-up.
    cross_subdomain_cookie: true,
    disable_session_recording: false,
    session_recording: { maskAllInputs: true },
  });
  posthog.register({ app });
}

/** Tie events to the signed-in account (skip anonymous demo accounts). */
export function identifyUser(user: { id: string; email: string; name: string; isAnonymous: boolean; tier?: string }) {
  if (!enabled || user.isAnonymous) return;
  if (posthog.get_distinct_id() === user.id) return;
  posthog.identify(user.id, { email: user.email, name: user.name, tier: user.tier });
}

/**
 * Funnel events captured in the browser. The rest of the funnel comes from the API with the account id:
 * signed_up (method email | google), subscription_started, subscription_canceled. Landing visits are the
 * landing site's own pageviews (app = landing).
 */
export type ClientEvent = "demo_started";

export function track(event: ClientEvent, properties: Record<string, unknown> = {}) {
  if (enabled) posthog.capture(event, properties);
}

export function resetAnalytics() {
  if (enabled) posthog.reset();
}
