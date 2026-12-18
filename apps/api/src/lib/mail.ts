import { env } from "../env";
import type { Email } from "../emails/layout";

/** Links and images in emails: the app (app.spottie.co, /brand assets) and the landing site (/landing photos). */
export const mailUrls = { appUrl: env.APP_URL, landingUrl: env.LANDING_URL ?? env.APP_URL };

/**
 * Send one email through Resend's HTTP API. Without RESEND_API_KEY (local dev) the email is printed instead,
 * so sign-up codes still show up in the API console.
 */
export async function sendEmail(to: string, email: Email): Promise<void> {
  if (!env.RESEND_API_KEY) {
    console.info(`[mail] RESEND_API_KEY not set; not sending.\n  to: ${to}\n  subject: ${email.subject}\n${email.text.replace(/^/gm, "  | ")}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [to],
      subject: email.subject,
      html: email.html,
      text: email.text,
      ...(env.EMAIL_REPLY_TO ? { reply_to: env.EMAIL_REPLY_TO } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

/** Fire and forget: auth flows must not wait on, or fail because of, the mail provider. */
export function sendEmailInBackground(to: string, email: Email, what: string) {
  sendEmail(to, email).catch((e) => console.error(`[mail] ${what} to ${to} failed:`, e));
}
