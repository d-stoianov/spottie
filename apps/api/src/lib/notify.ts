import { env } from "../env";

/**
 * Tell the owner about key moments (demo, sign-up, album, payment) in a Telegram DM from our bot.
 * Off without TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID (local dev). Keep personal data out of the text
 * (no names, emails or album titles): the account id links to the person in PostHog instead.
 */
export function notifyOwner(text: string, userId?: string) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return;
  const person = userId && env.POSTHOG_KEY ? `${env.POSTHOG_HOST.replace(".i.posthog.com", ".posthog.com")}/person/${encodeURIComponent(userId)}` : null;
  // Fire and forget: sign-ups and payments must not wait on, or fail because of, Telegram.
  fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: env.TELEGRAM_CHAT_ID,
      text: person ? `${text}\n${person}` : text,
      link_preview_options: { is_disabled: true },
    }),
    signal: AbortSignal.timeout(10_000),
  })
    .then(async (res) => {
      if (!res.ok) console.error(`[notify] Telegram ${res.status}: ${(await res.text()).slice(0, 300)}`);
    })
    // Only the message: the request URL holds the bot token.
    .catch((e) => console.error("[notify] Telegram failed:", e instanceof Error ? e.message : "unknown error"));
}
