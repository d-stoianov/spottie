import { PostHog } from "posthog-node";
import { env } from "../env";

/**
 * Server-side funnel events in PostHog (the same project as the landing site and webapp). They use the
 * account id as distinct id; the webapp identifies signed-in users with that id too, so these events join
 * the visitor's earlier landing and demo activity. Off without POSTHOG_KEY (local dev).
 */
const client = env.POSTHOG_KEY ? new PostHog(env.POSTHOG_KEY, { host: env.POSTHOG_HOST, flushAt: 1, flushInterval: 0 }) : null;

export type FunnelEvent = "signed_up" | "logged_in" | "album_created" | "subscription_started" | "subscription_canceled" | "storage_changed";

export function track(userId: string, event: FunnelEvent, properties: Record<string, unknown> = {}) {
  client?.capture({ distinctId: userId, event, properties: { app: "api", ...properties } });
}

export async function shutdownAnalytics() {
  await client?.shutdown();
}
