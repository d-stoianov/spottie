import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { createPolar, webhooks } from "@polar-sh/sdk/2026-10";
import { prisma } from "@spottie/db";
import { env } from "../env";
import { AppError } from "../lib/errors";
import { requireUser, type AppEnv } from "./context";
import { track } from "../lib/analytics";
import { notifyOwner } from "../lib/notify";

/**
 * Billing through Polar (polar.sh), our merchant of record: Polar sells to the customer, charges VAT and pays us out.
 * - Pro is a monthly subscription (POLAR_PRODUCT_PRO), started through Polar Checkout.
 * - Extra storage is a second subscription (POLAR_PRODUCT_STORAGE, unit-based: 1 unit = 100 GB). The first block goes
 *   through Checkout; after that the API changes its units (prorated). It follows Pro: it is cancelled and revoked with it.
 * - Polar's customer portal handles card, invoices, billing details and cancelling.
 * Customers are keyed by our user id (Polar's external customer id), so we store no Polar customer id.
 * The webhook is the only place that changes `user.plan`. Without POLAR_ACCESS_TOKEN + POLAR_PRODUCT_PRO billing is
 * off and the UI falls back to "contact us".
 */
const polar = env.POLAR_ACCESS_TOKEN ? createPolar({ accessToken: env.POLAR_ACCESS_TOKEN, environment: env.POLAR_SERVER }) : null;
type PolarClient = NonNullable<typeof polar>;
type Subscription = Awaited<ReturnType<PolarClient["subscriptions"]["get"]>>;

export const billingEnabled = Boolean(polar && env.POLAR_PRODUCT_PRO);
/** Extra storage (100 GB blocks) can be bought on top of Pro. */
export const storageAddonEnabled = billingEnabled && Boolean(env.POLAR_PRODUCT_STORAGE);
const MAX_EXTRA_BLOCKS = 50;

/** Subscription states that keep Pro (and paid storage). past_due keeps it while Polar retries the card. */
const PAID_STATUSES = ["active", "trialing", "past_due"];
const isPaid = (status: string | null | undefined) => Boolean(status && PAID_STATUSES.includes(status));

const settingsUrl = (query = "") => `${env.APP_URL.replace(/\/$/, "")}/settings${query}`;

function requirePolar(): PolarClient {
  if (!polar || !env.POLAR_PRODUCT_PRO) throw new HTTPException(503, { message: "Billing is not set up" });
  return polar;
}

/** The buyer's IP, so Polar shows the right currency and tax from the start. */
function clientIp(c: Context): string | undefined {
  const ip = c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
  return ip || undefined;
}

type CheckoutBody = Parameters<PolarClient["checkouts"]["create"]>[0];
/** Polar refuses emails it can't deliver to (422); then let the buyer type one in Checkout instead. */
async function createCheckout(p: PolarClient, body: CheckoutBody) {
  try {
    return await p.checkouts.create(body);
  } catch (e) {
    if (!body.customer_email || (e as { statusCode?: number }).statusCode !== 422) throw e;
    return await p.checkouts.create({ ...body, customer_email: undefined });
  }
}

async function portalUrl(p: PolarClient, userId: string) {
  const session = await p.customerSessions.create({ external_customer_id: userId, return_url: settingsUrl() });
  return session.customer_portal_url;
}

export const billing = new Hono<AppEnv>()
  /** Start a Pro subscription: returns the Polar Checkout URL (or the customer portal, if already subscribed). */
  .post("/checkout", async (c) => {
    const p = requirePolar();
    const sessionUser = requireUser(c);
    if (sessionUser.isAnonymous) throw new HTTPException(403, { message: "Create an account before upgrading" });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: sessionUser.id } });

    if (user.subscriptionId && isPaid(user.subscriptionStatus)) return c.json({ url: await portalUrl(p, user.id) });

    const checkout = await createCheckout(p, {
      products: [env.POLAR_PRODUCT_PRO!],
      external_customer_id: user.id,
      customer_email: user.email,
      customer_name: user.name,
      customer_ip_address: clientIp(c),
      allow_discount_codes: true,
      metadata: { userId: user.id },
      success_url: settingsUrl("?billing=success"),
      return_url: settingsUrl("?billing=cancelled"),
    });
    return c.json({ url: checkout.url });
  })
  /**
   * Set how many extra 100 GB blocks the account has (0 removes the add-on). Without a storage subscription yet,
   * answers `{ url }`: Polar Checkout for that many blocks. Otherwise changes the subscription's units, prorated.
   */
  .post("/storage", async (c) => {
    const p = requirePolar();
    if (!env.POLAR_PRODUCT_STORAGE) throw new HTTPException(503, { message: "Extra storage is not set up" });
    const body = (await c.req.json().catch(() => ({}))) as { blocks?: unknown };
    const blocks = Number(body.blocks);
    if (!Number.isInteger(blocks) || blocks < 0 || blocks > MAX_EXTRA_BLOCKS) throw new HTTPException(400, { message: "Choose 0 to 50 blocks" });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: requireUser(c).id } });
    if (user.plan !== "PRO" || !user.subscriptionId) throw new AppError(402, "STORAGE_NEEDS_PRO", "Extra storage is available on Pro.");

    const current = user.storageSubscriptionId ? await p.subscriptions.get(user.storageSubscriptionId).catch(() => null) : null;
    if (!current || !isPaid(current.status)) {
      if (blocks === 0) {
        await prisma.user.update({ where: { id: user.id }, data: { extraStorageBlocks: 0 } });
        return c.json({ blocks: 0 });
      }
      const checkout = await createCheckout(p, {
        products: [env.POLAR_PRODUCT_STORAGE],
        units: blocks,
        external_customer_id: user.id,
        customer_email: user.email,
        customer_name: user.name,
        customer_ip_address: clientIp(c),
        metadata: { userId: user.id },
        success_url: settingsUrl("?billing=storage"),
        return_url: settingsUrl(),
      });
      return c.json({ url: checkout.url });
    }

    if (blocks === 0) await p.subscriptions.revoke(current.id);
    else await p.subscriptions.update(current.id, { units: blocks, proration_behavior: "prorate" });
    // The webhook confirms it too; update now so the new space shows straight away.
    await prisma.user.update({ where: { id: user.id }, data: { extraStorageBlocks: blocks } });
    track(user.id, "storage_changed", { blocks });
    return c.json({ blocks });
  })
  /** Polar's customer portal: card, billing details, invoices, cancel. */
  .post("/portal", async (c) => {
    const p = requirePolar();
    const user = await prisma.user.findUniqueOrThrow({ where: { id: requireUser(c).id } });
    if (!user.subscriptionId) throw new HTTPException(404, { message: "No billing account yet" });
    return c.json({ url: await portalUrl(p, user.id) });
  });

async function userFor(sub: Subscription) {
  const userId = sub.customer?.external_id || (typeof sub.metadata?.userId === "string" ? sub.metadata.userId : null);
  const user = userId ? await prisma.user.findUnique({ where: { id: userId } }) : null;
  if (!user) console.warn(`[billing] no user for subscription ${sub.id} (customer ${sub.customer_id})`);
  return user;
}

/** Copy the Pro subscription onto its user: plan, status, renewal date, cancel flag. */
async function syncPro(p: PolarClient, sub: Subscription) {
  const user = await userFor(sub);
  if (!user) return;
  // A newer subscription replaced this one (e.g. re-subscribed): ignore news about the old one.
  if (user.subscriptionId && user.subscriptionId !== sub.id && !isPaid(sub.status)) return;

  const pro = isPaid(sub.status);
  // Funnel: the moment an account starts or stops paying (Pro set by hand never passes through here).
  const value = { plan: "pro", value: sub.amount / 100, currency: sub.currency.toUpperCase() };
  const price = `${value.value.toFixed(2)} ${value.currency}`;
  if (pro && user.plan !== "PRO") {
    track(user.id, "subscription_started", { ...value, status: sub.status });
    notifyOwner(`💰 Pro started: ${price} (${sub.status})`, user.id);
  }
  if (!pro && user.plan === "PRO" && user.subscriptionId === sub.id) {
    track(user.id, "subscription_canceled", { ...value, status: sub.status });
    notifyOwner(`👋 Pro ended: ${price} (${sub.status})`, user.id);
  }
  await prisma.user.update({
    where: { id: user.id },
    data: {
      plan: pro ? "PRO" : "FREE",
      subscriptionId: sub.id,
      subscriptionStatus: sub.status,
      currentPeriodEnd: sub.current_period_end ? new Date(sub.current_period_end) : null,
      cancelAtPeriodEnd: sub.cancel_at_period_end,
      ...(pro ? {} : { extraStorageBlocks: 0 }),
    },
  });
  console.info(`[billing] ${user.id}: ${sub.status} → ${pro ? "PRO" : "FREE"}`);

  // Extra storage follows Pro: it ends when Pro ends, and stops renewing when Pro does.
  if (!user.storageSubscriptionId) return;
  const storage = await p.subscriptions.get(user.storageSubscriptionId).catch(() => null);
  if (!storage || !isPaid(storage.status)) return;
  if (!pro) await p.subscriptions.revoke(storage.id);
  else if (storage.cancel_at_period_end !== sub.cancel_at_period_end) await p.subscriptions.update(storage.id, { cancel_at_period_end: sub.cancel_at_period_end });
}

/** Copy the storage subscription onto its user: how many 100 GB blocks are paid for. */
async function syncStorage(sub: Subscription) {
  const user = await userFor(sub);
  if (!user) return;
  if (user.storageSubscriptionId && user.storageSubscriptionId !== sub.id && !isPaid(sub.status)) return;
  const blocks = isPaid(sub.status) && user.plan === "PRO" ? Math.min(sub.units ?? 0, MAX_EXTRA_BLOCKS) : 0;
  await prisma.user.update({ where: { id: user.id }, data: { storageSubscriptionId: sub.id, extraStorageBlocks: blocks } });
  console.info(`[billing] ${user.id}: storage ${sub.status} → ${blocks} block(s)`);
}

/** POST /api/billing/webhook: Polar events, verified with POLAR_WEBHOOK_SECRET. Mounted before the session middleware. */
export async function polarWebhook(c: Context) {
  if (!polar || !env.POLAR_WEBHOOK_SECRET) return c.json({ error: "Billing is not set up" }, 503);
  let event: Awaited<ReturnType<typeof webhooks.validateEvent>>;
  try {
    // The signature covers the exact raw body, so read it as text before anything parses it.
    event = await webhooks.validateEvent(await c.req.text(), Object.fromEntries(c.req.raw.headers), env.POLAR_WEBHOOK_SECRET);
  } catch (e) {
    if (e instanceof webhooks.PolarWebhookUnknownTypeError) return c.json({ ignored: true }, 202);
    if (e instanceof webhooks.PolarWebhookVerificationError) {
      console.warn("[billing] webhook signature check failed:", e.message);
      return c.json({ error: "Invalid signature" }, 403);
    }
    console.warn("[billing] bad webhook:", e instanceof Error ? e.message : e);
    return c.json({ error: "Bad webhook" }, 400);
  }

  if (event.type.startsWith("subscription.")) {
    // Polar doesn't promise delivery order: read the subscription as it is now rather than trust the payload.
    const payload = event.data as Subscription;
    const sub = await polar.subscriptions.get(payload.id).catch(() => payload);
    if (sub.product_id === env.POLAR_PRODUCT_PRO) await syncPro(polar, sub);
    else if (sub.product_id === env.POLAR_PRODUCT_STORAGE) await syncStorage(sub);
  }
  return c.json({ received: true });
}
